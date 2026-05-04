import { useDeferredValue, useMemo } from "react";

import { getHighlighter } from "@/renderer/lib/highlighter";

import { CopyButton } from "./copy-button";

interface Props {
  code: string;
  lang: string;
}

export const CodeBlock = ({ code, lang }: Props) => {
  // WHY: During streaming, `code` changes 10-30 times/sec. useDeferredValue
  // lets React batch updates and only re-run Shiki highlighting when idle.
  const deferredCode = useDeferredValue(code);

  const html = useMemo(() => {
    const hl = getHighlighter();
    if (!hl) return null;

    const loadedLangs = hl.getLoadedLanguages();
    const safeLang = loadedLangs.includes(lang) ? lang : "text";

    return hl.codeToHtml(deferredCode, {
      lang: safeLang,
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
    });
  }, [deferredCode, lang]);

  return (
    <div className="group my-2 overflow-hidden rounded-md bg-neutral-100 dark:bg-neutral-900">
      <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-1 dark:border-neutral-800">
        <span className="text-[10px] text-muted-foreground">{lang}</span>
        <CopyButton text={code} />
      </div>
      {html ? (
        <div
          className="overflow-x-auto p-3 text-[11px] leading-relaxed [&_pre]:!m-0 [&_pre]:!bg-transparent [&_pre]:!p-0 [&_code]:!bg-transparent"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className="overflow-x-auto p-3 text-[11px] leading-relaxed">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
};
