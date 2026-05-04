import {
  DownloadIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
  ScanIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";

import {
  Dialog,
  DialogContent,
} from "@/renderer/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/renderer/components/ui/tabs";
import { rpc } from "@/renderer/lib/rpc";
import { loadMermaid, sanitizeSvg } from "@/renderer/lib/mermaid";

import { CodeBlock } from "./code-block";

// --- ZoomPanViewer -----------------------------------------------------------

const MIN_SCALE = 0.1;
const MAX_SCALE = 5;
const ZOOM_STEP = 0.15;

interface ZoomPanViewerProps {
  svgHtml: string;
}

const ZoomPanViewer = ({ svgHtml }: ZoomPanViewerProps) => {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });

  // WHY: Refs for drag state to avoid re-renders on every mousemove.
  const dragging = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

  // WHY: Computes scale + translate to fit the SVG content within the container
  // at ~90% fill, capped at scale 1 so small diagrams aren't blown up.
  // Uses the SVG element's intrinsic width/height attributes (not getBoundingClientRect)
  // so the measurement is independent of the current transform state.
  const computeFit = useCallback(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return { scale: 1, x: 0, y: 0 };

    const containerRect = container.getBoundingClientRect();
    const svg = content.querySelector("svg");

    let contentW: number;
    let contentH: number;

    if (svg) {
      // WHY: Read intrinsic dimensions from SVG attributes/viewBox to avoid
      // measuring a rect that already has a CSS transform applied.
      const wAttr = parseFloat(svg.getAttribute("width") || "0");
      const hAttr = parseFloat(svg.getAttribute("height") || "0");
      if (wAttr > 0 && hAttr > 0) {
        contentW = wAttr;
        contentH = hAttr;
      } else {
        const vb = svg.viewBox?.baseVal;
        if (vb && vb.width > 0 && vb.height > 0) {
          contentW = vb.width;
          contentH = vb.height;
        } else {
          contentW = content.scrollWidth;
          contentH = content.scrollHeight;
        }
      }
    } else {
      contentW = content.scrollWidth;
      contentH = content.scrollHeight;
    }

    if (contentW === 0 || contentH === 0) return { scale: 1, x: 0, y: 0 };

    const FILL = 0.9;
    const scaleX = (containerRect.width * FILL) / contentW;
    const scaleY = (containerRect.height * FILL) / contentH;
    const fitScale = clampScale(Math.min(scaleX, scaleY, 1));

    const x = (containerRect.width - contentW * fitScale) / 2;
    const y = (containerRect.height - contentH * fitScale) / 2;

    return { scale: fitScale, x, y };
  }, []);

  const fitToView = useCallback(() => {
    const fit = computeFit();
    setScale(fit.scale);
    setTranslate({ x: fit.x, y: fit.y });
  }, [computeFit]);

  // WHY: On mount (and when svgHtml changes), measure SVG natural dimensions
  // and center it via translate — no CSS flex centering so zoom math stays correct.
  useEffect(() => {
    // Wait one frame for the SVG to be rendered in the DOM before measuring.
    const frame = requestAnimationFrame(() => {
      fitToView();
    });
    return () => cancelAnimationFrame(frame);
  }, [svgHtml, fitToView]);

  // WHY: React registers onWheel as passive by default (React 18+), making
  // preventDefault() a no-op. Imperative listener with { passive: false }
  // ensures we can prevent container scroll during zoom.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const direction = e.deltaY < 0 ? 1 : -1;
      const factor = 1 + direction * ZOOM_STEP;

      setScale((prev) => {
        const next = clampScale(prev * factor);
        const ratio = next / prev;
        setTranslate((t) => ({
          x: cursorX - ratio * (cursorX - t.x),
          y: cursorY - ratio * (cursorY - t.y),
        }));
        return next;
      });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const handleMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    lastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.style.cursor = "grabbing";
  }, []);

  const handleMouseMove = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const dx = e.clientX - lastPos.current.x;
    const dy = e.clientY - lastPos.current.y;
    lastPos.current = { x: e.clientX, y: e.clientY };
    setTranslate((t) => ({ x: t.x + dx, y: t.y + dy }));
  }, []);

  const handleMouseUp = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    dragging.current = false;
    e.currentTarget.style.cursor = "grab";
  }, []);

  const handleDoubleClick = useCallback(() => {
    fitToView();
  }, [fitToView]);

  const zoomIn = useCallback(() => {
    setScale((s) => clampScale(s * (1 + ZOOM_STEP)));
  }, []);

  const zoomOut = useCallback(() => {
    setScale((s) => clampScale(s * (1 - ZOOM_STEP)));
  }, []);

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-1 border-b border-neutral-200 px-3 py-1.5 dark:border-neutral-800">
        <button
          type="button"
          onClick={zoomOut}
          className="rounded p-1 text-muted-foreground hover:bg-neutral-200 hover:text-foreground dark:hover:bg-neutral-800"
        >
          <MinusIcon className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[3.5rem] text-center text-[11px] tabular-nums text-muted-foreground">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={zoomIn}
          className="rounded p-1 text-muted-foreground hover:bg-neutral-200 hover:text-foreground dark:hover:bg-neutral-800"
        >
          <PlusIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={fitToView}
          className="rounded p-1 text-muted-foreground hover:bg-neutral-200 hover:text-foreground dark:hover:bg-neutral-800"
          title="Fit to view"
        >
          <ScanIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Canvas area */}
      <div
        ref={containerRef}
        className="relative flex-1 cursor-grab overflow-hidden"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
      >
        <div
          ref={contentRef}
          style={{
            transform: `translate(${translate.x}px, ${translate.y}px) scale(${scale})`,
            transformOrigin: "0 0",
            display: "inline-block",
          }}
          dangerouslySetInnerHTML={{ __html: svgHtml }}
        />
      </div>
    </div>
  );
};

// --- MermaidBlock ------------------------------------------------------------

interface Props {
  code: string;
}

export const MermaidBlock = ({ code }: Props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const mermaid = await loadMermaid();
        if (cancelled) return;

        const id = `mermaid-${crypto.randomUUID().slice(0, 8)}`;
        const { svg: rawSvg } = await mermaid.default.render(id, code);
        if (cancelled) return;

        const sanitized = sanitizeSvg(rawSvg);
        setSvg(sanitized);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleExport = async () => {
    if (!containerRef.current) return;
    const svgEl = containerRef.current.querySelector("svg");
    if (!svgEl) return;

    // WHY: Clone the SVG and force explicit width/height attributes matching
    // the display size so that when rendered as an Image, the natural
    // dimensions equal the intended export dimensions (not the viewBox
    // intrinsic size which may differ).
    const bbox = svgEl.getBoundingClientRect();
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("width", `${bbox.width}`);
    clone.setAttribute("height", `${bbox.height}`);

    const canvas = document.createElement("canvas");
    canvas.width = bbox.width * 2;
    canvas.height = bbox.height * 2;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(2, 2);

    const svgData = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.src =
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgData);
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });
    ctx.drawImage(img, 0, 0, bbox.width, bbox.height);

    const dataUrl = canvas.toDataURL("image/png");
    await rpc("renderer.export.png", { dataUrl, suggestedName: "diagram.png" });
  };

  return (
    <div className="my-2 overflow-hidden rounded-md bg-neutral-100 dark:bg-neutral-900">
      <Tabs defaultValue={error ? "code" : "diagram"}>
        <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-1 dark:border-neutral-800">
          <TabsList variant="line">
            <TabsTrigger value="diagram">Diagram</TabsTrigger>
            <TabsTrigger value="code">Code</TabsTrigger>
          </TabsList>
          {svg && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                className="text-muted-foreground hover:text-foreground"
              >
                <MaximizeIcon className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="text-muted-foreground hover:text-foreground"
              >
                <DownloadIcon className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <TabsContent value="diagram" className="p-3">
          {loading && (
            <div className="text-[11px] text-muted-foreground animate-pulse">
              Rendering diagram...
            </div>
          )}
          {error && (
            <div className="text-[11px] text-red-500">
              Failed to render: {error}
            </div>
          )}
          {svg && (
            <div
              ref={containerRef}
              className="flex justify-center overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}
        </TabsContent>

        <TabsContent value="code">
          <CodeBlock code={code} lang="mermaid" />
        </TabsContent>
      </Tabs>

      {/* WHY: sm:max-w-none overrides DialogContent's base sm:max-w-sm. */}
      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="h-[95vh] max-w-[95vw] sm:max-w-[95vw] p-0">
          {svg && <ZoomPanViewer svgHtml={svg} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};
