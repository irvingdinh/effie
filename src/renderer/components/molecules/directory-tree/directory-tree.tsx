import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { Skeleton } from "@/renderer/components/ui/skeleton";
import { rpc } from "@/renderer/lib/rpc";
import { cn } from "@/renderer/lib/utils";
import type { DirectoryEntry } from "@/shared/rpc";

type DirectoryTreeProps = {
  // Optional. When omitted, the backend defaults to the user's home
  // directory and the tree adopts that path as its root after the
  // first response lands.
  initialRoot?: string;
  selectedPath?: string;
  onSelect: (path: string) => void;
  showFiles?: boolean;
  enableUpAffordance?: boolean;
};

export const DirectoryTree = ({
  initialRoot,
  selectedPath,
  onSelect,
  showFiles = false,
  enableUpAffordance = false,
}: DirectoryTreeProps) => {
  const [root, setRoot] = useState<string | undefined>(initialRoot);

  const canGoUp =
    enableUpAffordance && root != null && root !== "/" && root.length > 0;
  const parent = canGoUp && root ? posixDirname(root) : null;

  return (
    <div className="bg-background flex flex-col overflow-hidden rounded-md border">
      <div className="bg-muted/30 flex items-center gap-1.5 border-b px-2 py-1.5 text-xs">
        {canGoUp && parent ? (
          <button
            type="button"
            onClick={() => setRoot(parent)}
            className="hover:bg-muted focus-visible:ring-ring/40 flex items-center gap-1 rounded px-1.5 py-0.5 outline-none focus-visible:ring-2"
            title={`Go up to ${parent}`}
          >
            <ArrowUpIcon className="size-3" />
            <span>Up</span>
          </button>
        ) : null}
        <span className="text-muted-foreground truncate" title={root}>
          {root ?? "…"}
        </span>
      </div>
      <ScrollArea className="h-56">
        <div className="py-1">
          <DirectoryEntries
            path={root}
            onPathResolved={setRoot}
            depth={0}
            selectedPath={selectedPath}
            onSelect={onSelect}
            showFiles={showFiles}
          />
        </div>
      </ScrollArea>
    </div>
  );
};

type DirectoryEntriesProps = {
  // Undefined at the top level when the parent has no `initialRoot`
  // and is waiting for the backend to resolve a default. Recursive
  // (expanded) levels always pass a concrete path.
  path?: string;
  // Top-level only. Called once with the path the backend resolved
  // when `path` was undefined, so the parent can adopt it as the
  // current root.
  onPathResolved?: (path: string) => void;
  depth: number;
  selectedPath?: string;
  onSelect: (path: string) => void;
  showFiles: boolean;
};

const DirectoryEntries = ({
  path,
  onPathResolved,
  depth,
  selectedPath,
  onSelect,
  showFiles,
}: DirectoryEntriesProps) => {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["filesystem.directory.list", path ?? null],
    queryFn: async () => {
      const result = await rpc(
        "filesystem.directory.list",
        path ? { path } : {},
      );
      // When called with no path, seed the cache under the resolved key
      // so the re-render after `onPathResolved` doesn't refetch.
      if (!path) {
        queryClient.setQueryData(
          ["filesystem.directory.list", result.path],
          result,
        );
      }
      return result;
    },
  });

  useEffect(() => {
    if (!path && data?.path && onPathResolved) {
      onPathResolved(data.path);
    }
  }, [path, data, onPathResolved]);

  if (isLoading) {
    return (
      <div className="space-y-1 px-2 py-1">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-4 w-32" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="text-muted-foreground px-2 py-1 text-xs"
        style={{ paddingLeft: indentPx(depth) }}
      >
        Cannot read folder
      </div>
    );
  }

  const entries = (data?.entries ?? []).filter(
    (e) => e.isDirectory || showFiles,
  );

  if (entries.length === 0) {
    return (
      <div
        className="text-muted-foreground px-2 py-1 text-xs italic"
        style={{ paddingLeft: indentPx(depth) }}
      >
        {showFiles ? "Empty" : "No subfolders"}
      </div>
    );
  }

  return (
    <ul role="tree">
      {entries.map((entry) => (
        <DirectoryEntryRow
          key={entry.absolutePath}
          entry={entry}
          depth={depth}
          selectedPath={selectedPath}
          onSelect={onSelect}
          showFiles={showFiles}
        />
      ))}
    </ul>
  );
};

type DirectoryEntryRowProps = {
  entry: DirectoryEntry;
  depth: number;
  selectedPath?: string;
  onSelect: (path: string) => void;
  showFiles: boolean;
};

const DirectoryEntryRow = ({
  entry,
  depth,
  selectedPath,
  onSelect,
  showFiles,
}: DirectoryEntryRowProps) => {
  const [expanded, setExpanded] = useState(false);
  const isSelected = selectedPath === entry.absolutePath;

  return (
    <li
      role="treeitem"
      aria-expanded={entry.isDirectory ? expanded : undefined}
    >
      <button
        type="button"
        onClick={() => {
          if (entry.isDirectory) {
            setExpanded((v) => !v);
          }
          onSelect(entry.absolutePath);
        }}
        className={cn(
          "hover:bg-muted/60 focus-visible:bg-muted/80 flex w-full items-center gap-1 px-2 py-0.5 text-left text-xs outline-none",
          isSelected && "bg-accent text-accent-foreground hover:bg-accent",
          entry.isHidden && "text-muted-foreground",
        )}
        style={{ paddingLeft: indentPx(depth) }}
      >
        {entry.isDirectory ? (
          expanded ? (
            <ChevronDownIcon className="size-3 shrink-0" />
          ) : (
            <ChevronRightIcon className="size-3 shrink-0" />
          )
        ) : (
          <span className="size-3 shrink-0" />
        )}
        {entry.isDirectory ? (
          <FolderIcon className="size-3 shrink-0" />
        ) : (
          <FileIcon className="size-3 shrink-0" />
        )}
        <span className="truncate">{entry.name}</span>
      </button>
      {entry.isDirectory && expanded ? (
        <DirectoryEntries
          path={entry.absolutePath}
          depth={depth + 1}
          selectedPath={selectedPath}
          onSelect={onSelect}
          showFiles={showFiles}
        />
      ) : null}
    </li>
  );
};

const indentPx = (depth: number): number => 8 + depth * 12;

// Posix-only: Effie is macOS-first per agents/IDEA.md. Windows path
// separators (`\`) aren't handled; revisit when Windows support lands.
const posixDirname = (p: string): string => {
  const trimmed = p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
  const lastSlash = trimmed.lastIndexOf("/");
  if (lastSlash <= 0) return "/";
  return trimmed.slice(0, lastSlash);
};
