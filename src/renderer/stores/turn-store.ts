import { create } from "zustand";

import type { ContentBlock, PushEvent } from "@/shared/push";

export type TurnStatus = "idle" | "in_progress";

interface TurnEntry {
  status: "in_progress";
  contentBlocks: ContentBlock[];
  workspaceId: string;
}

interface TurnStore {
  threads: Map<string, TurnEntry>;
  handleEvent: (event: PushEvent) => void;
  getStatus: (threadId: string) => TurnStatus;
  getBlocks: (threadId: string) => ContentBlock[];
  isWorkspaceActive: (workspaceId: string) => boolean;
}

const EMPTY_BLOCKS: ContentBlock[] = [];

export const useTurnStore = create<TurnStore>((set, get) => ({
  threads: new Map(),

  handleEvent: (event) => {
    set((state) => {
      const threads = new Map(state.threads);

      switch (event.type) {
        case "turn.started":
          threads.set(event.threadId, {
            status: "in_progress",
            contentBlocks: [],
            workspaceId: event.workspaceId,
          });
          break;

        // WHY: immutable spread is idiomatic Zustand — the new array
        // reference lets selectors detect the change. Typical turns are
        // 10–50 blocks; O(n²) total copies stay in the low-KB range.
        case "turn.content": {
          const current = threads.get(event.threadId);
          if (current) {
            threads.set(event.threadId, {
              ...current,
              contentBlocks: [...current.contentBlocks, event.block],
            });
          }
          break;
        }

        case "turn.completed":
        case "turn.error":
        case "turn.cancelled":
          threads.delete(event.threadId);
          break;
      }

      return { threads };
    });
  },

  getStatus: (threadId) => {
    return get().threads.has(threadId) ? "in_progress" : "idle";
  },

  getBlocks: (threadId) => {
    return get().threads.get(threadId)?.contentBlocks ?? EMPTY_BLOCKS;
  },

  isWorkspaceActive: (workspaceId) => {
    for (const entry of get().threads.values()) {
      if (entry.workspaceId === workspaceId) return true;
    }
    return false;
  },
}));
