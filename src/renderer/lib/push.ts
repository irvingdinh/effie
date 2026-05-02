import { queryClient } from "@/renderer/router";
import { useTurnStore } from "@/renderer/stores/turn-store";
import type { PushEvent } from "@/shared/push";

export function initPushChannel(): () => void {
  return window.api.on((raw) => {
    const event = raw as PushEvent;
    useTurnStore.getState().handleEvent(event);

    if (
      event.type === "turn.completed" ||
      event.type === "turn.error" ||
      event.type === "turn.cancelled"
    ) {
      void queryClient.invalidateQueries({
        queryKey: ["messages", event.threadId],
      });
      void queryClient.invalidateQueries({ queryKey: ["threads"] });
    }

    if (event.type === "thread.renamed") {
      void queryClient.invalidateQueries({ queryKey: ["threads"] });
    }
  });
}
