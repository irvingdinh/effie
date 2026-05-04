import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import { Pulse } from "@/renderer/components/atoms/pulse";
import { MarkdownContent } from "@/renderer/components/molecules/markdown/markdown-content";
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
