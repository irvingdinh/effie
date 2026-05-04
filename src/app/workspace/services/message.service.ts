import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { Repository } from "typeorm";

import { ThreadEntity } from "@/app/core/entities/thread.entity";
import { WorkspaceEntity } from "@/app/core/entities/workspace.entity";
import { PushService } from "@/app/core/services/push.service";
import { RpcError } from "@/app/rpc";
import { ClaudeCliService } from "@/app/workspace/services/claude-cli.service";
import { MessageStorageService } from "@/app/workspace/services/message-storage.service";
import { ThreadService } from "@/app/workspace/services/thread.service";
import { TurnRegistryService } from "@/app/workspace/services/turn-registry.service";
import threadNamingPromptTemplate from "@/app/workspace/templates/thread-naming-prompt.hbs?raw";
import {
  type Message,
  type ThreadSettings,
  rpcErrorCodes,
} from "@/shared/rpc";

import { TemplateService } from "./template.service";

@Injectable()
export class MessageService {
  private readonly logger = new Logger(MessageService.name);

  constructor(
    @InjectRepository(ThreadEntity)
    private readonly threadRepository: Repository<ThreadEntity>,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    private readonly storage: MessageStorageService,
    private readonly cli: ClaudeCliService,
    private readonly turnRegistry: TurnRegistryService,
    private readonly pushService: PushService,
    private readonly threadService: ThreadService,
    private readonly templateService: TemplateService,
  ) {}

  async send(input: {
    threadId: string;
    content: string;
    settings?: ThreadSettings;
  }): Promise<{ userMessage: Message }> {
    const thread = await this.threadRepository.findOne({
      where: { id: input.threadId },
    });
    if (!thread) {
      throw new RpcError(
        rpcErrorCodes.notFound,
        `Thread not found: ${input.threadId}`,
      );
    }

    if (this.turnRegistry.status(input.threadId) === "in_progress") {
      throw new RpcError(
        rpcErrorCodes.turnInProgress,
        "A turn is already in progress for this thread.",
      );
    }

    const workspace = await this.workspaceRepository.findOne({
      where: { id: thread.workspaceId },
    });
    if (!workspace) {
      throw new RpcError(
        rpcErrorCodes.notFound,
        `Workspace not found: ${thread.workspaceId}`,
      );
    }

    if (input.settings) {
      await this.threadRepository.update(
        { id: thread.id },
        {
          model: input.settings.model,
          effort: input.settings.effort,
          permissionMode: input.settings.permissionMode,
        },
      );
      thread.model = input.settings.model;
      thread.effort = input.settings.effort;
      thread.permissionMode = input.settings.permissionMode;
    }

    const userMessage: Message = {
      id: randomUUID(),
      threadId: thread.id,
      role: "user",
      content: input.content,
      createdAt: new Date(),
    };
    await this.storage.append(thread.id, userMessage);

    this.startTurn(thread, workspace, input.content);

    return { userMessage };
  }

  async start(input: {
    workspaceId: string;
    content: string;
    settings?: ThreadSettings;
  }): Promise<{ thread: ThreadEntity; userMessage: Message }> {
    const workspace = await this.workspaceRepository.findOne({
      where: { id: input.workspaceId },
    });
    if (!workspace) {
      throw new RpcError(
        rpcErrorCodes.notFound,
        `Workspace not found: ${input.workspaceId}`,
      );
    }

    const thread = await this.threadService.create({
      workspaceId: input.workspaceId,
      name: input.content,
    });

    if (input.settings) {
      await this.threadRepository.update(
        { id: thread.id },
        {
          model: input.settings.model,
          effort: input.settings.effort,
          permissionMode: input.settings.permissionMode,
        },
      );
      thread.model = input.settings.model;
      thread.effort = input.settings.effort;
      thread.permissionMode = input.settings.permissionMode;
    }

    const userMessage: Message = {
      id: randomUUID(),
      threadId: thread.id,
      role: "user",
      content: input.content,
      createdAt: new Date(),
    };
    await this.storage.append(thread.id, userMessage);

    this.startTurn(thread, workspace, input.content);
    this.startNaming(thread, workspace, input.content);

    return { thread, userMessage };
  }

  stop(input: { threadId: string }): { cancelled: boolean } {
    const cancelled = this.turnRegistry.cancel(input.threadId);
    if (cancelled) {
      this.pushService.send({
        type: "turn.cancelled",
        threadId: input.threadId,
      });
    }
    return { cancelled };
  }

  list(input: { threadId: string }): Promise<Message[]> {
    return this.storage.readAll(input.threadId);
  }

  private startTurn(
    thread: ThreadEntity,
    workspace: WorkspaceEntity,
    prompt: string,
  ): void {
    const { child, done } = this.cli.stream({
      prompt,
      cwd: workspace.cwd,
      sessionId: thread.sessionId,
      model: thread.model,
      effort: thread.effort,
      permissionMode: thread.permissionMode,
      onContentBlock: (block) => {
        const turn = this.turnRegistry.get(thread.id);
        if (turn) turn.contentBlocks.push(block);
        this.pushService.send({
          type: "turn.content",
          threadId: thread.id,
          block,
        });
      },
    });

    this.turnRegistry.register(thread.id, workspace.id, child);
    this.pushService.send({
      type: "turn.started",
      threadId: thread.id,
      workspaceId: workspace.id,
    });

    done
      .then(async (result) => {
        // WHY: cancel() removes the turn from the registry before the
        // process exits. If the entry is already gone, this turn was
        // cancelled — skip persisting and pushing to avoid ghost messages.
        const turn = this.turnRegistry.get(thread.id);
        if (!turn) return;

        const contentBlocks = turn.contentBlocks;
        this.turnRegistry.remove(thread.id);

        const assistantMessage: Message = {
          id: randomUUID(),
          threadId: thread.id,
          role: "assistant",
          content: JSON.stringify(contentBlocks),
          createdAt: new Date(),
        };
        await this.storage.append(thread.id, assistantMessage);

        await this.threadRepository.update(
          { id: thread.id },
          { sessionId: result.sessionId, lastActivityAt: new Date() },
        );

        this.pushService.send({
          type: "turn.completed",
          threadId: thread.id,
          result,
        });
      })
      .catch((error) => {
        // WHY: same guard as .then() — cancel() already removed the
        // entry and sent turn.cancelled; emitting turn.error here would
        // double-notify the renderer.
        if (!this.turnRegistry.get(thread.id)) return;

        this.turnRegistry.remove(thread.id);
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Turn failed for thread ${thread.id}: ${message}`);
        this.pushService.send({
          type: "turn.error",
          threadId: thread.id,
          error: message,
        });
      });
  }

  private startNaming(
    thread: ThreadEntity,
    workspace: WorkspaceEntity,
    prompt: string,
  ): void {
    const namingPrompt = this.templateService.render(
      threadNamingPromptTemplate,
      { prompt },
    );

    this.cli
      .generateText({ prompt: namingPrompt, cwd: workspace.cwd })
      .then(async (title) => {
        if (!title) return;
        const renamed = await this.threadService.rename(thread.id, title);
        this.pushService.send({
          type: "thread.renamed",
          threadId: renamed.id,
          workspaceId: workspace.id,
          name: renamed.name,
        });
      })
      // WHY: benign NOT_FOUND if the thread is deleted while the naming
      // call is in flight — the truncated-prompt name is gone with the
      // thread anyway. No guard needed; the warn is informational.
      .catch((error) => {
        this.logger.warn(
          `Naming failed for thread ${thread.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }
}
