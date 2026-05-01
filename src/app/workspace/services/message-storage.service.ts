import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OnEvent } from "@nestjs/event-emitter";
import { appendFile, mkdir, readFile, unlink } from "fs/promises";
import { dirname, join } from "path";

import type { AppConfig } from "@/app/core/config/config";
import {
  type ThreadDeletedPayload,
  WorkspaceEvents,
} from "@/app/workspace/events";
import type { Message } from "@/shared/rpc";

@Injectable()
export class MessageStorageService {
  private readonly logger = new Logger(MessageStorageService.name);
  // WHY: per-thread promise chain serialises appends so two concurrent
  // `append` calls (e.g. user line + an event listener) can't interleave
  // bytes inside one file. Borrowed from the previous prototype.
  private readonly writeQueues = new Map<string, Promise<void>>();
  // WHY: a thread can be deleted while `MessageService.send` is mid-turn
  // (between the user-line append and the assistant-line append). The
  // tombstone is set by `onThreadDeleted` and checked in `writeLine` so
  // the post-delete append no-ops instead of recreating the JSONL file
  // we just unlinked. Capped FIFO: UUIDs are never reused, so evicting an
  // old tombstone is safe — it only reopens the race for that specific id,
  // and only if a still-in-flight send for it survived MAX_TOMBSTONES later
  // deletions. Cap is well above any plausible burst on a personal tool.
  private static readonly MAX_TOMBSTONES = 256;
  private readonly tombstones = new Set<string>();

  constructor(private readonly configService: ConfigService) {}

  append(threadId: string, message: Message): Promise<void> {
    const previous = this.writeQueues.get(threadId) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => this.writeLine(threadId, message));
    this.writeQueues.set(threadId, next);
    // WHY: drop the queue entry once the latest write resolves so the
    // map doesn't accumulate tombstones for inactive threads. Only clear
    // if no newer write has been enqueued in the meantime.
    next.finally(() => {
      if (this.writeQueues.get(threadId) === next) {
        this.writeQueues.delete(threadId);
      }
    });
    return next;
  }

  async readAll(threadId: string): Promise<Message[]> {
    const path = this.jsonlPath(threadId);
    let raw: string;
    try {
      raw = await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const lines = raw.split("\n").filter((line) => line.length > 0);
    const out: Message[] = [];
    // WHY: skip malformed lines instead of failing the whole read.
    // A truncated last-line (power-loss, mid-fsync) shouldn't brick the
    // entire thread — JSONL's append-only shape lets us drop the bad
    // line and keep the rest.
    for (const line of lines) {
      try {
        out.push(this.parseLine(line));
      } catch (error) {
        this.logger.warn(
          `Skipping malformed JSONL line in thread ${threadId}: ${String(error)}`,
        );
      }
    }
    return out;
  }

  @OnEvent(WorkspaceEvents.threadDeleted)
  async onThreadDeleted(payload: ThreadDeletedPayload): Promise<void> {
    this.addTombstone(payload.id);
    const path = this.jsonlPath(payload.id);
    try {
      await unlink(path);
    } catch (error) {
      // ENOENT is fine — thread had no messages.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        this.logger.error(
          `Failed to delete JSONL for thread ${payload.id}: ${String(error)}`,
        );
      }
    }
    this.writeQueues.delete(payload.id);
  }

  private addTombstone(id: string): void {
    this.tombstones.add(id);
    if (this.tombstones.size > MessageStorageService.MAX_TOMBSTONES) {
      // Set iterates in insertion order; the first value is the oldest.
      const oldest = this.tombstones.values().next().value;
      if (oldest !== undefined) this.tombstones.delete(oldest);
    }
  }

  private async writeLine(threadId: string, message: Message): Promise<void> {
    if (this.tombstones.has(threadId)) return;
    const path = this.jsonlPath(threadId);
    try {
      await mkdir(dirname(path), { recursive: true });
      const line = JSON.stringify({
        ...message,
        createdAt: message.createdAt.toISOString(),
      });
      await appendFile(path, line + "\n", "utf8");
    } catch (error) {
      // WHY: log here so a fire-and-forget caller (none today, but the
      // append() return value is easy to forget) at least leaves a
      // breadcrumb. The error is also re-thrown so awaiting callers see
      // it normally.
      this.logger.error(
        `Failed to append to thread ${threadId}: ${String(error)}`,
      );
      throw error;
    }
  }

  private parseLine(line: string): Message {
    const raw = JSON.parse(line) as Omit<Message, "createdAt"> & {
      createdAt: string;
    };
    return { ...raw, createdAt: new Date(raw.createdAt) };
  }

  private jsonlPath(threadId: string): string {
    const config = this.configService.get<AppConfig>("root")!;
    return join(config.data.dir, "threads", `${threadId}.jsonl`);
  }
}
