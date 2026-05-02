import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { Card } from "@/renderer/components/ui/card";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { rpc } from "@/renderer/lib/rpc";
import { useTurnStore } from "@/renderer/stores/turn-store";

import {
  EmptyState,
  MessageBubble,
  PendingBubble,
  StreamingBubble,
} from "./messages";
import { PromptInput } from "./prompt-input";

export const ThreadPage = () => {
  const params = useParams({ strict: false });
  const threadId = params.threadId;
  const workspaceId = params.workspaceId;

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const turnStatus = useTurnStore((s) => s.getStatus(threadId ?? ""));
  const streamingBlocks = useTurnStore((s) => s.getBlocks(threadId ?? ""));
  const isInProgress = turnStatus === "in_progress";

  const { data: messages } = useQuery({
    queryKey: ["messages", threadId],
    queryFn: () => rpc("workspace.message.list", { threadId: threadId! }),
    enabled: !!threadId,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages?.length, streamingBlocks.length, isInProgress]);

  if (!threadId || !workspaceId) return null;

  return (
    <Card className="flex h-full flex-col gap-0 py-0">
      <ScrollArea className="relative min-h-0 flex-1">
        {messages?.length === 0 && !isInProgress ? (
          <EmptyState />
        ) : (
          <div className="space-y-2 p-2">
            {messages?.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {isInProgress && streamingBlocks.length === 0 ? (
              <PendingBubble />
            ) : null}

            {isInProgress && streamingBlocks.length > 0 ? (
              <StreamingBubble blocks={streamingBlocks} />
            ) : null}

            <div ref={bottomRef} />
          </div>
        )}
      </ScrollArea>

      <PromptInput threadId={threadId} workspaceId={workspaceId} />
    </Card>
  );
};
