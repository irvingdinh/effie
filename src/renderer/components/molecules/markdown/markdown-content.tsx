import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/renderer/lib/utils";

import { CodeBlock } from "./code-block";
import { MermaidBlock } from "./mermaid-block";

const markdownStyles = cn(
  "text-xs leading-relaxed",
  "[&_p]:my-1.5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
  "[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5",
  "[&_li]:my-0.5",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-neutral-100 [&_:not(pre)>code]:dark:bg-neutral-900 [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-px [&_:not(pre)>code]:text-[11px]",
  "[&_a]:underline [&_a]:underline-offset-2",
  "[&_h1]:text-sm [&_h1]:font-semibold [&_h1]:mt-2 [&_h1]:mb-1",
  "[&_h2]:text-sm [&_h2]:font-semibold [&_h2]:mt-2 [&_h2]:mb-1",
  "[&_h3]:font-semibold [&_h3]:mt-2 [&_h3]:mb-1",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-current/30 [&_blockquote]:pl-2 [&_blockquote]:opacity-80",
  "[&_table]:my-2 [&_table]:border-collapse",
  "[&_th]:border [&_th]:px-2 [&_th]:py-1 [&_th]:font-semibold",
  "[&_td]:border [&_td]:px-2 [&_td]:py-1",
);

interface Props {
  content: string;
}

export const MarkdownContent = ({ content }: Props) => (
  <div className={markdownStyles}>
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        pre({ children }) {
          return <>{children}</>;
        },
        code({ className, children }) {
          const match = /language-(\w+)/.exec(className || "");
          const lang = match?.[1];
          const code = String(children).replace(/\n$/, "");

          // WHY: Fenced code blocks have a language class OR contain newlines.
          // A fenced block with no language identifier has no className but still
          // contains newlines in its content, distinguishing it from inline code.
          const isFenced = !!className || code.includes("\n");

          if (!isFenced) {
            return <code>{children}</code>;
          }

          if (lang === "mermaid") {
            return <MermaidBlock code={code} />;
          }

          return <CodeBlock code={code} lang={lang ?? "text"} />;
        },
      }}
    >
      {content}
    </ReactMarkdown>
  </div>
);
