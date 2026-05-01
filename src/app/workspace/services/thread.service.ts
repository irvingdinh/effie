import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { Repository } from "typeorm";

import { ThreadEntity } from "@/app/core/entities/thread.entity";
import { WorkspaceEntity } from "@/app/core/entities/workspace.entity";
import { RpcError } from "@/app/rpc";
import {
  type WorkspaceDeletedPayload,
  WorkspaceEvents,
} from "@/app/workspace/events";
import { rpcErrorCodes, THREAD_NAME_MAX_LENGTH } from "@/shared/rpc";

const UNTITLED_THREAD_NAME = "Untitled";

@Injectable()
export class ThreadService {
  constructor(
    @InjectRepository(ThreadEntity)
    private readonly threadRepository: Repository<ThreadEntity>,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
  ) {}

  // The `exists`-then-`save` pair is intentionally not wrapped in a
  // transaction. A concurrent `WorkspaceService.delete` could theoretically
  // interleave at the await boundary and leave an orphan thread row, but the
  // worst case is a few invisible bytes (no list query surfaces it) — well
  // below Effie's personal-tool stability bar (see IDEA.md _Positioning_).
  async create(input: { workspaceId: string }): Promise<ThreadEntity> {
    const workspaceExists = await this.workspaceRepository.exists({
      where: { id: input.workspaceId },
    });
    if (!workspaceExists) {
      throw new RpcError(
        rpcErrorCodes.notFound,
        `Workspace not found: ${input.workspaceId}`,
      );
    }

    const now = new Date();
    const entity = this.threadRepository.create({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      name: UNTITLED_THREAD_NAME,
      lastActivityAt: now,
    });
    return this.threadRepository.save(entity);
  }

  list(input: { workspaceId: string }): Promise<ThreadEntity[]> {
    return this.threadRepository.find({
      where: { workspaceId: input.workspaceId },
      order: { lastActivityAt: "DESC", id: "ASC" },
    });
  }

  async rename(id: string, name: string): Promise<ThreadEntity> {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      throw new RpcError(rpcErrorCodes.validation, "Thread name is required.");
    }
    const next = trimmed.slice(0, THREAD_NAME_MAX_LENGTH);

    const thread = await this.threadRepository.findOne({ where: { id } });
    if (!thread) {
      throw new RpcError(rpcErrorCodes.notFound, `Thread not found: ${id}`);
    }
    // `lastActivityAt` is intentionally not bumped here — it tracks chat
    // activity, not metadata edits. See DESIGN.md _Entities_.
    thread.name = next;
    return this.threadRepository.save(thread);
  }

  async delete(id: string): Promise<{ id: string }> {
    const result = await this.threadRepository.delete({ id });
    if (!result.affected) {
      throw new RpcError(rpcErrorCodes.notFound, `Thread not found: ${id}`);
    }
    return { id };
  }

  @OnEvent(WorkspaceEvents.deleted)
  async onWorkspaceDeleted(payload: WorkspaceDeletedPayload): Promise<void> {
    await this.threadRepository.delete({ workspaceId: payload.id });
  }
}
