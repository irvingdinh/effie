import DOMPurify from "dompurify";

type MermaidModule = typeof import("mermaid");

let mermaidModule: MermaidModule | null = null;
let mermaidLoading: Promise<MermaidModule> | null = null;

export async function loadMermaid(): Promise<MermaidModule> {
  if (mermaidModule) return mermaidModule;
  if (mermaidLoading) return mermaidLoading;

  mermaidLoading = import("mermaid").then((m) => {
    m.default.initialize({
      startOnLoad: false,
      securityLevel: "strict",
    });
    mermaidModule = m;
    return m;
  }).catch((e) => {
    mermaidLoading = null;
    throw e;
  });

  return mermaidLoading;
}

export function sanitizeSvg(svg: string): string {
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
  });
}
