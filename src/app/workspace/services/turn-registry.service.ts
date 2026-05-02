import { Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import type { ChildProcess } from "child_process";

import {
  type ThreadDeletedPayload,
  WorkspaceEvents,
} from "@/app/workspace/events";
import type { ContentBlock } from "@/shared/push";

export type TurnStatus = "idle" | "in_progress";

export interface RunningTurn {
  threadId: string;
  workspaceId: string;
  child: ChildProcess;
  contentBlocks: ContentBlock[];
  startedAt: Date;
}

@Injectable()
export class TurnRegistryService {
  private readonly logger = new Logger(TurnRegistryService.name);
  private readonly turns = new Map<string, RunningTurn>();

  register(
    threadId: string,
    workspaceId: string,
    child: ChildProcess,
  ): RunningTurn {
    const turn: RunningTurn = {
      threadId,
      workspaceId,
      child,
      contentBlocks: [],
      startedAt: new Date(),
    };
    this.turns.set(threadId, turn);
    return turn;
  }

  get(threadId: string): RunningTurn | undefined {
    return this.turns.get(threadId);
  }

  remove(threadId: string): void {
    this.turns.delete(threadId);
  }

  status(threadId: string): TurnStatus {
    return this.turns.has(threadId) ? "in_progress" : "idle";
  }

  activeThreadIds(): string[] {
    return [...this.turns.keys()];
  }

  isWorkspaceActive(workspaceId: string): boolean {
    for (const turn of this.turns.values()) {
      if (turn.workspaceId === workspaceId) return true;
    }
    return false;
  }

  cancel(threadId: string): boolean {
    const turn = this.turns.get(threadId);
    if (!turn) return false;

    turn.child.kill("SIGTERM");
    setTimeout(() => {
      if (!turn.child.killed) turn.child.kill("SIGKILL");
    }, 2_000);

    this.turns.delete(threadId);
    return true;
  }

  // WHY: only SIGTERM, no SIGKILL fallback — this runs during
  // before-quit when the event loop is about to exit. The 2s setTimeout
  // from cancel() would never fire. The OS reaps orphaned children.
  cancelAll(): void {
    for (const [threadId, turn] of this.turns) {
      turn.child.kill("SIGTERM");
      this.logger.log(`Killed turn for thread ${threadId} on app quit`);
    }
    this.turns.clear();
  }

  @OnEvent(WorkspaceEvents.threadDeleted)
  onThreadDeleted(payload: ThreadDeletedPayload): void {
    if (this.turns.has(payload.id)) {
      this.cancel(payload.id);
      this.logger.log(
        `Cancelled active turn for deleted thread ${payload.id}`,
      );
    }
  }
}
