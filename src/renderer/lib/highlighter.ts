import { createHighlighter, type Highlighter } from "shiki";

let instance: Highlighter | null = null;
let loading: Promise<Highlighter> | null = null;

export async function initHighlighter(): Promise<Highlighter> {
  if (instance) return instance;
  if (loading) return loading;

  loading = createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: [
      "typescript",
      "javascript",
      "tsx",
      "jsx",
      "json",
      "html",
      "css",
      "python",
      "java",
      "bash",
      "shell",
      "yaml",
      "toml",
      "markdown",
      "sql",
      "rust",
      "go",
      "c",
      "cpp",
      "xml",
      "diff",
      "dockerfile",
    ],
  });

  loading.catch(() => {
    loading = null;
  });

  instance = await loading;
  return instance;
}

export function getHighlighter(): Highlighter | null {
  return instance;
}
