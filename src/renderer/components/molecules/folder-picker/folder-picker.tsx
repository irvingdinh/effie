import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  FolderIcon,
} from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/renderer/components/ui/button";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { rpc } from "@/renderer/lib/rpc";
import { cn } from "@/renderer/lib/utils";

type FolderPickerProps = {
  value: string;
  onChange: (path: string) => void;
};

export const FolderPicker = ({ value, onChange }: FolderPickerProps) => {
  const [showHidden, setShowHidden] = useState(false);
  const queryClient = useQueryClient();
  const breadcrumbRef = useRef<HTMLDivElement>(null);

  // Empty value triggers a "no path" RPC call; backend resolves to home dir
  // and the response is adopted via onChange.
  const path = value || undefined;

  const { data, error } = useQuery({
    queryKey: ["filesystem.directory.list", path ?? null],
    queryFn: async () => {
      const result = await rpc(
        "filesystem.directory.list",
        path ? { path } : {},
      );
      if (!path) {
        // Seed cache under resolved key so the re-render after onChange
        // doesn't refetch.
        queryClient.setQueryData(
          ["filesystem.directory.list", result.path],
          result,
        );
      }
      return result;
    },
  });

  useEffect(() => {
    if (!value && data?.path) {
      onChange(data.path);
    }
  }, [value, data, onChange]);

  const currentPath = value || data?.path || "";
  const isRoot = currentPath === "/";
  const parent = !isRoot && currentPath ? posixDirname(currentPath) : null;
  const segments = breadcrumbSegments(currentPath);

  // Pin the breadcrumb scroll to the right edge whenever the path grows so
  // the deepest segment (the current selection) stays visible.
  useLayoutEffect(() => {
    const el = breadcrumbRef.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
  }, [currentPath]);

  const folders = (data?.entries ?? [])
    .filter((e) => e.isDirectory)
    .filter((e) => showHidden || !e.isHidden);

  return (
    <div className="bg-background flex flex-col overflow-hidden rounded-md border">
      <div className="bg-muted/30 flex items-center gap-1 border-b px-1.5 py-1">
        <div
          ref={breadcrumbRef}
          className="flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex items-center gap-0.5 text-xs whitespace-nowrap">
            {segments.map((seg, idx) => {
              const isLast = idx === segments.length - 1;
              return (
                <Fragment key={seg.path}>
                  {idx > 0 ? (
                    <ChevronRightIcon className="text-muted-foreground size-3 shrink-0" />
                  ) : null}
                  {isLast ? (
                    <span className="px-1 py-0.5 font-medium" title={seg.path}>
                      {seg.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onChange(seg.path)}
                      className="hover:bg-muted focus-visible:ring-ring/40 rounded px-1 py-0.5 outline-none focus-visible:ring-2"
                      title={seg.path}
                    >
                      {seg.label}
                    </button>
                  )}
                </Fragment>
              );
            })}
            {segments.length === 0 ? (
              <span className="text-muted-foreground px-1 py-0.5">…</span>
            ) : null}
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => setShowHidden((v) => !v)}
          aria-label={
            showHidden ? "Hide hidden folders" : "Show hidden folders"
          }
          title={showHidden ? "Hide hidden folders" : "Show hidden folders"}
        >
          {showHidden ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
      </div>

      <ScrollArea className="h-56">
        <div className="py-1">
          {error ? (
            <div className="text-muted-foreground px-2 py-1 text-xs">
              Cannot read folder
            </div>
          ) : (
            <ul>
              {parent ? (
                <li>
                  <button
                    type="button"
                    onClick={() => onChange(parent)}
                    className="hover:bg-muted/60 focus-visible:bg-muted/80 flex w-full items-center gap-1.5 px-2 py-0.5 text-left text-xs outline-none"
                    title={`Go to ${parent}`}
                  >
                    <ArrowUpIcon className="size-3 shrink-0" />
                    <span className="truncate">..</span>
                  </button>
                </li>
              ) : null}
              {folders.map((entry) => (
                <li key={entry.absolutePath}>
                  <button
                    type="button"
                    onClick={() => onChange(entry.absolutePath)}
                    className={cn(
                      "hover:bg-muted/60 focus-visible:bg-muted/80 flex w-full items-center gap-1.5 px-2 py-0.5 text-left text-xs outline-none",
                      entry.isHidden && "text-muted-foreground",
                    )}
                  >
                    <FolderIcon className="size-3 shrink-0" />
                    <span className="truncate">{entry.name}</span>
                  </button>
                </li>
              ))}
              {data && !parent && folders.length === 0 ? (
                <li className="text-muted-foreground px-2 py-1 text-xs italic">
                  No subfolders
                </li>
              ) : null}
            </ul>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};

type BreadcrumbSegment = { label: string; path: string };

const breadcrumbSegments = (p: string): BreadcrumbSegment[] => {
  if (!p) return [];
  if (p === "/") return [{ label: "/", path: "/" }];
  const parts = p.split("/").filter(Boolean);
  const segments: BreadcrumbSegment[] = [{ label: "/", path: "/" }];
  let acc = "";
  for (const part of parts) {
    acc += `/${part}`;
    segments.push({ label: part, path: acc });
  }
  return segments;
};

// Posix-only: Effie is macOS-first per agents/IDEA.md. Windows path
// separators (`\`) aren't handled; revisit when Windows support lands.
const posixDirname = (p: string): string => {
  const trimmed = p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
  const lastSlash = trimmed.lastIndexOf("/");
  if (lastSlash <= 0) return "/";
  return trimmed.slice(0, lastSlash);
};
