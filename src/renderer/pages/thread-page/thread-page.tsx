import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { PromptInput } from "@/renderer/components/molecules/prompt-input";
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

export const ThreadPage = () => {
  const params = useParams({ strict: false });
  const threadId = params.threadId;
  const workspaceId = params.workspaceId;
  const queryClient = useQueryClient();

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const turnStatus = useTurnStore((s) => s.getStatus(threadId ?? ""));
  const streamingBlocks = useTurnStore((s) => s.getBlocks(threadId ?? ""));
  const isInProgress = turnStatus === "in_progress";

  const { data: messages } = useQuery({
    queryKey: ["messages", threadId],
    queryFn: () => rpc("workspace.message.list", { threadId: threadId! }),
    enabled: !!threadId,
  });

  const mutation = useMutation({
    mutationFn: (content: string) =>
      rpc("workspace.message.send", { threadId: threadId!, content }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
    },
  });

  const handleSubmit = async (content: string): Promise<void> => {
    await mutation.mutateAsync(content);
  };

  const handleStop = () => {
    void rpc("workspace.message.stop", { threadId: threadId! });
  };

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

      <PromptInput
        onSubmit={handleSubmit}
        isPending={mutation.isPending}
        isStreaming={isInProgress}
        onStop={handleStop}
        autoFocusKey={threadId}
      />
    </Card>
  );
};
