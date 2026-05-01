import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { Repository } from "typeorm";

import { ThreadEntity } from "@/app/core/entities/thread.entity";
import { WorkspaceEntity } from "@/app/core/entities/workspace.entity";
import { RpcError } from "@/app/rpc";
import { ClaudeCliService } from "@/app/workspace/services/claude-cli.service";
import { MessageStorageService } from "@/app/workspace/services/message-storage.service";
import { type Message, rpcErrorCodes } from "@/shared/rpc";

@Injectable()
export class MessageService {
  constructor(
    @InjectRepository(ThreadEntity)
    private readonly threadRepository: Repository<ThreadEntity>,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    private readonly storage: MessageStorageService,
    private readonly cli: ClaudeCliService,
  ) {}

  async send(input: {
    threadId: string;
    content: string;
  }): Promise<{ userMessage: Message; assistantMessage: Message }> {
    const thread = await this.threadRepository.findOne({
      where: { id: input.threadId },
    });
    if (!thread) {
      throw new RpcError(
        rpcErrorCodes.notFound,
        `Thread not found: ${input.threadId}`,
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

    const userMessage: Message = {
      id: randomUUID(),
      threadId: thread.id,
      role: "user",
      content: input.content,
      createdAt: new Date(),
    };
    // WHY: we persist the user line *before* invoking claude. If claude
    // fails, the user's prompt stays on disk so they can see (and retry)
    // exactly what they sent. Mirrors meloetta's behaviour.
    await this.storage.append(thread.id, userMessage);

    const cliResult = await this.cli.run({
      prompt: input.content,
      cwd: workspace.cwd,
      sessionId: thread.sessionId,
    });

    const assistantMessage: Message = {
      id: randomUUID(),
      threadId: thread.id,
      role: "assistant",
      content: cliResult.assistantText,
      createdAt: new Date(),
    };
    await this.storage.append(thread.id, assistantMessage);

    // WHY: claude reuses the same session id when --resume is passed, so
    // writing it on every turn is idempotent — keeps us robust against
    // the (currently unreachable) case where the id ever changes.
    //
    // WHY (split JSONL/DB write): a transient failure here means the
    // user sees both turns in the renderer (read from JSONL) but the
    // next prompt is sent without --resume — claude treats it as a new
    // session. Annoying but recoverable; below the personal-tool
    // stability bar to add a transactional wrapper.
    await this.threadRepository.update(
      { id: thread.id },
      { sessionId: cliResult.sessionId, lastActivityAt: new Date() },
    );

    return { userMessage, assistantMessage };
  }

  list(input: { threadId: string }): Promise<Message[]> {
    return this.storage.readAll(input.threadId);
  }
}
