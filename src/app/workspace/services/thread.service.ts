import { Injectable } from "@nestjs/common";
import { EventEmitter2, OnEvent } from "@nestjs/event-emitter";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { Repository } from "typeorm";

import { ThreadEntity } from "@/app/core/entities/thread.entity";
import { WorkspaceEntity } from "@/app/core/entities/workspace.entity";
import { RpcError } from "@/app/rpc";
import {
  type ThreadDeletedPayload,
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
    private readonly eventEmitter: EventEmitter2,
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
    // activity, not metadata edits.
    thread.name = next;
    return this.threadRepository.save(thread);
  }

  async delete(id: string): Promise<{ id: string }> {
    const exists = await this.threadRepository.exists({ where: { id } });
    if (!exists) {
      throw new RpcError(rpcErrorCodes.notFound, `Thread not found: ${id}`);
    }
    // WHY: emit before delete so listener failures (e.g. JSONL unlink)
    // reject the cascade with the row intact, instead of after with
    // orphaned files. Same pattern as `WorkspaceService.delete`.
    const payload: ThreadDeletedPayload = { id };
    await this.eventEmitter.emitAsync(WorkspaceEvents.threadDeleted, payload);
    await this.threadRepository.delete({ id });
    return { id };
  }

  @OnEvent(WorkspaceEvents.deleted)
  async onWorkspaceDeleted(payload: WorkspaceDeletedPayload): Promise<void> {
    // WHY: re-emit per-thread so JSONL/attachment listeners (subscribed to
    // `workspace.thread.deleted`) can clean up without racing the bulk row
    // delete below. Find ids first, emit per-id, then bulk delete.
    const threads = await this.threadRepository.find({
      where: { workspaceId: payload.id },
      select: ["id"],
    });
    // WHY: `allSettled` rather than `all` — a single listener failure on
    // one thread shouldn't halt the whole cascade and leave other
    // threads' files orphaned. The single-thread emit-before-delete
    // guarantee from DECISIONS.md still holds for the per-thread case;
    // here we trade that guarantee at the cascade level for graceful
    // partial cleanup. Per-thread errors are logged via the listener.
    await Promise.allSettled(
      threads.map((thread) =>
        this.eventEmitter.emitAsync(WorkspaceEvents.threadDeleted, {
          id: thread.id,
        } satisfies ThreadDeletedPayload),
      ),
    );
    await this.threadRepository.delete({ workspaceId: payload.id });
  }
}
