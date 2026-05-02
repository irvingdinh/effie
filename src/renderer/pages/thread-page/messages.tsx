import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Pulse } from "@/renderer/components/atoms/pulse";
import { cn } from "@/renderer/lib/utils";
import type { ContentBlock } from "@/shared/push";
import type { Message } from "@/shared/rpc";

export const EmptyState = () => (
  <div className="absolute top-1/2 left-1/2 -translate-1/2">
    <p>Start the conversation by sending a message.</p>
  </div>
);

export const PendingBubble = () => (
  <Pulse color="yellow" label="Initializing..." />
);

export const StreamingBubble = ({ blocks }: { blocks: ContentBlock[] }) => (
  <div className="flex w-full flex-col justify-start gap-2">
    <div className="w-full rounded-md">
      <div className="space-y-2">
        {blocks.map((block, i) => (
          <ContentBlockView key={i} block={block} />
        ))}
      </div>
    </div>

    <Pulse color="yellow" label="Streaming..." />
  </div>
);

export const MessageBubble = ({ message }: { message: Message }) => {
  const isUser = message.role === "user";
  return (
    <div
      className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "w-full rounded-md",
          isUser && "bg-primary text-primary-foreground",
          isUser && "w-auto max-w-[85%] px-2 py-1",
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
  "[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-neutral-100 [&_pre]:dark:bg-black [&_pre]:p-2 [&_pre]:text-[11px]",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-neutral-100 [&_:not(pre)>code]:dark:bg-black [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-px [&_:not(pre)>code]:text-[11px]",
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
