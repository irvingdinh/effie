import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  SendHorizonalIcon,
  SquareIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import { Card } from "@/renderer/components/ui/card";
import { rpc, RpcError } from "@/renderer/lib/rpc";
import { cn } from "@/renderer/lib/utils";
import { useTurnStore } from "@/renderer/stores/turn-store";
import type { ContentBlock } from "@/shared/push";
import type { Message } from "@/shared/rpc";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";

export const ThreadPage = () => {
  const params = useParams({ strict: false });
  const threadId = params.threadId;
  const workspaceId = params.workspaceId;

  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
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
      setDraft("");
      await queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
    },
    onError: (err) => {
      setSubmitError(err instanceof RpcError ? err.message : String(err));
      void queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
    },
  });

  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages?.length, streamingBlocks.length, isInProgress]);

  if (!threadId) return null;

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 && !isInProgress;

  const submit = () => {
    if (!canSend) return;
    setSubmitError(null);
    mutation.mutate(trimmed);
  };

  const handleStop = () => {
    void rpc("workspace.message.stop", { threadId });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <Card className="flex h-full flex-col gap-0 py-0">
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 px-3 py-3">
          {messages?.length === 0 && !isInProgress ? (
            <EmptyState />
          ) : (
            messages?.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))
          )}
          {isInProgress && streamingBlocks.length > 0 ? (
            <StreamingBubble blocks={streamingBlocks} />
          ) : null}
          {isInProgress && streamingBlocks.length === 0 ? (
            <PendingBubble />
          ) : null}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <div className="flex flex-col gap-2 border-t px-3 py-2">
        {submitError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Send a message…  (⌘ + Enter)"
            rows={3}
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex-1 resize-none rounded-md border px-2 py-1.5 text-xs leading-relaxed shadow-xs focus-visible:ring-1 focus-visible:outline-none"
          />
          {isInProgress ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={handleStop}
              aria-label="Stop"
            >
              <SquareIcon />
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              size="sm"
              disabled={!canSend}
              aria-label="Send"
            >
              <SendHorizonalIcon />
              Send
            </Button>
          )}
        </form>
      </div>
    </Card>
  );
};

const EmptyState = () => (
  <div className="text-muted-foreground flex h-full items-center justify-center text-center text-xs">
    <p>Start the conversation by sending a message.</p>
  </div>
);

const PendingBubble = () => (
  <div className="text-muted-foreground animate-pulse px-1 text-xs">
    Effie is thinking…
  </div>
);

const StreamingBubble = ({ blocks }: { blocks: ContentBlock[] }) => (
  <div className="flex w-full justify-start">
    <div className="bg-muted max-w-[85%] rounded-lg px-3 py-2">
      <div className="space-y-2">
        {blocks.map((block, i) => (
          <ContentBlockView key={i} block={block} />
        ))}
      </div>
      <div className="mt-1 h-2 w-2 animate-pulse rounded-full bg-amber-400" />
    </div>
  </div>
);

const ContentBlockView = ({ block }: { block: ContentBlock }) => {
  if (block.type === "text") {
    return <MarkdownContent content={block.text} />;
  }
  if (block.type === "tool_use") {
    return <ToolUseBlock name={block.name} input={block.input} />;
  }
  if (block.type === "tool_result") {
    return <ToolResultBlock content={block.content} />;
  }
  return null;
};

const ToolUseBlock = ({ name, input }: { name: string; input: unknown }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border-muted-foreground/20 rounded border text-[11px]">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="text-muted-foreground flex w-full items-center gap-1 px-2 py-1 text-left"
      >
        {expanded ? (
          <ChevronDownIcon className="h-3 w-3" />
        ) : (
          <ChevronRightIcon className="h-3 w-3" />
        )}
        <span className="font-medium">{name}</span>
      </button>
      {expanded ? (
        <pre className="overflow-x-auto border-t px-2 py-1 text-[10px]">
          {JSON.stringify(input, null, 2)}
        </pre>
      ) : null}
    </div>
  );
};

const ToolResultBlock = ({ content }: { content: unknown }) => {
  const [expanded, setExpanded] = useState(false);
  const text =
    typeof content === "string" ? content : JSON.stringify(content, null, 2);
  const truncated = text.length > 200;

  return (
    <div className="border-muted-foreground/20 rounded border text-[11px]">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="text-muted-foreground flex w-full items-center gap-1 px-2 py-1 text-left"
      >
        {expanded ? (
          <ChevronDownIcon className="h-3 w-3" />
        ) : (
          <ChevronRightIcon className="h-3 w-3" />
        )}
        <span className="font-medium">Result</span>
      </button>
      {expanded ? (
        <pre className="overflow-x-auto border-t px-2 py-1 text-[10px]">
          {text}
        </pre>
      ) : truncated ? (
        <pre className="text-muted-foreground overflow-x-auto border-t px-2 py-1 text-[10px]">
          {text.slice(0, 200)}…
        </pre>
      ) : null}
    </div>
  );
};

const MessageBubble = ({ message }: { message: Message }) => {
  const isUser = message.role === "user";
  return (
    <div
      className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "max-w-[85%] rounded-lg px-3 py-2",
          isUser ? "bg-primary text-primary-foreground" : "bg-muted",
        )}
      >
        {isUser ? (
          <MarkdownContent content={message.content} />
        ) : (
          <AssistantContent content={message.content} />
        )}
      </div>
    </div>
  );
};

const AssistantContent = ({ content }: { content: string }) => {
  const blocks = parseAssistantContent(content);
  return (
    <div className="space-y-2">
      {blocks.map((block, i) => (
        <ContentBlockView key={i} block={block} />
      ))}
    </div>
  );
};

function parseAssistantContent(content: string): ContentBlock[] {
  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) return parsed as ContentBlock[];
  } catch {
    // Legacy plain-text format
  }
  return [{ type: "text", text: content }];
}

const markdownStyles = [
  "text-xs leading-relaxed",
  "[&_p]:my-1.5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
  "[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_li]:my-0.5",
  "[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-black/20 [&_pre]:p-2 [&_pre]:text-[11px]",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-black/15 [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-px [&_:not(pre)>code]:text-[11px]",
  "[&_a]:underline [&_a]:underline-offset-2",
  "[&_h1]:text-sm [&_h1]:font-semibold [&_h1]:mt-2 [&_h1]:mb-1",
  "[&_h2]:text-sm [&_h2]:font-semibold [&_h2]:mt-2 [&_h2]:mb-1",
  "[&_h3]:font-semibold [&_h3]:mt-2 [&_h3]:mb-1",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-current/30 [&_blockquote]:pl-2 [&_blockquote]:opacity-80",
  "[&_table]:my-2 [&_table]:border-collapse",
  "[&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:font-semibold",
  "[&_td]:border [&_td]:px-2 [&_td]:py-1",
].join(" ");

const MarkdownContent = ({ content }: { content: string }) => (
  <div className={markdownStyles}>
    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
  </div>
);
