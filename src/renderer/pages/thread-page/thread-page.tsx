import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { AlertCircleIcon, SendHorizonalIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import { Card } from "@/renderer/components/ui/card";
import { rpc, RpcError } from "@/renderer/lib/rpc";
import { cn } from "@/renderer/lib/utils";
import type { Message } from "@/shared/rpc";

export const ThreadPage = () => {
  const params = useParams({ strict: false });
  const threadId = params.threadId;
  const workspaceId = params.workspaceId;

  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["messages", threadId] }),
        // WHY: `lastActivityAt` on the thread row changes — refresh the
        // sidebar so the just-active thread floats to the top.
        queryClient.invalidateQueries({ queryKey: ["threads", workspaceId] }),
      ]);
    },
    onError: (err) => {
      setSubmitError(err instanceof RpcError ? err.message : String(err));
      // WHY: the user line was persisted to JSONL before the CLI call
      // (see message.service.ts). Refresh so the just-typed prompt
      // shows up in the conversation alongside the error alert,
      // instead of vanishing without trace.
      void queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
    },
  });

  // WHY: re-focus when the user opens a new thread, mirroring how the
  // composer "wants" attention as the primary affordance on this page.
  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId]);

  // WHY: stick to bottom when the message list grows or while we are
  // waiting for an assistant turn (so the placeholder is always visible).
  // MVP behaviour is unconditional jump; promote to a near-bottom
  // heuristic if it bites users mid-scroll.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages?.length, mutation.isPending]);

  if (!threadId) return null;

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 && !mutation.isPending;

  const submit = () => {
    if (!canSend) return;
    setSubmitError(null);
    mutation.mutate(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Cmd+Enter (mac) and Ctrl+Enter (others) submit. Plain Enter inserts
    // a newline — multi-line prompts are common.
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <Card className="flex h-full flex-col gap-0 py-0">
      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {messages?.length === 0 ? (
          <EmptyState />
        ) : (
          messages?.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))
        )}
        {mutation.isPending ? <PendingBubble /> : null}
        <div ref={bottomRef} />
      </div>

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
          {/* WHY: the textarea stays enabled while a turn is in flight so
              the user can compose the next prompt while waiting. The Send
              button (below) is what gates submission — `canSend` is the
              single chokepoint preventing double-submits. */}
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Send a message…  (⌘ + Enter)"
            rows={3}
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex-1 resize-none rounded-md border px-2 py-1.5 text-xs leading-relaxed shadow-xs focus-visible:ring-1 focus-visible:outline-none"
          />
          <Button type="submit" size="sm" disabled={!canSend} aria-label="Send">
            <SendHorizonalIcon />
            {mutation.isPending ? "Sending…" : "Send"}
          </Button>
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
        <MarkdownContent content={message.content} />
      </div>
    </div>
  );
};

// WHY: project has no `@tailwindcss/typography` plugin, so `prose` is
// unavailable. Hand-styling the descendant selectors via arbitrary
// variants gives readable defaults for the MVP — promote to a real
// typography plugin if/when chat formatting becomes a felt problem.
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
