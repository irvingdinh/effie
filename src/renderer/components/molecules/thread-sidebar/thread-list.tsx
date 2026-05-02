import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/renderer/components/ui/context-menu";
import { Item, ItemContent, ItemTitle } from "@/renderer/components/ui/item";
import { useNow } from "@/renderer/hooks/use-now";
import { rpc } from "@/renderer/lib/rpc";
import { useTurnStore } from "@/renderer/stores/turn-store";
import type { Thread } from "@/shared/rpc";

import { DeleteThreadDialog } from "./delete-dialog";
import { RenameThreadDialog } from "./rename-dialog";

export const ThreadList = () => {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId;
  const now = useNow(60_000);

  const [pendingRename, setPendingRename] = useState<Thread | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Thread | null>(null);

  const { data: threads } = useQuery({
    queryKey: ["threads", workspaceId],
    queryFn: () => rpc("workspace.thread.list", { workspaceId: workspaceId! }),
    enabled: !!workspaceId,
  });

  if (!workspaceId) {
    return (
      <EmptyState>
        <p>Select a workspace to view threads.</p>
      </EmptyState>
    );
  }

  return (
    <>
      {threads ? (
        threads.length > 0 ? (
          <div className="flex flex-col">
            {threads.map((thread) => (
              <ThreadRow
                key={thread.id}
                thread={thread}
                now={now}
                onRequestRename={() => setPendingRename(thread)}
                onRequestDelete={() => setPendingDelete(thread)}
              />
            ))}
          </div>
        ) : (
          <EmptyState>
            <p>No threads yet.</p>
            <p>
              Click <span className="font-medium">+</span> to create one.
            </p>
          </EmptyState>
        )
      ) : null}

      <RenameThreadDialog
        thread={pendingRename}
        workspaceId={workspaceId}
        onClose={() => setPendingRename(null)}
      />

      <DeleteThreadDialog
        thread={pendingDelete}
        workspaceId={workspaceId}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
};

const EmptyState = ({ children }: { children: React.ReactNode }) => (
  <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-1 p-4 text-center text-xs">
    {children}
  </div>
);

type ThreadRowProps = {
  thread: Thread;
  now: number;
  onRequestRename: () => void;
  onRequestDelete: () => void;
};

const ThreadRow = ({
  thread,
  now,
  onRequestRename,
  onRequestDelete,
}: ThreadRowProps) => {
  const params = useParams({ strict: false });
  const isActive = params.threadId === thread.id;
  const isRunning =
    useTurnStore((s) => s.getStatus(thread.id)) === "in_progress";

  return (
    <ContextMenu>
      <ContextMenuTrigger>
        <Item
          variant={isActive ? "muted" : "default"}
          size="xs"
          className="px-1.5 py-1"
          asChild
        >
          <Link
            to="/workspaces/$workspaceId/threads/$threadId"
            params={{
              workspaceId: thread.workspaceId,
              threadId: thread.id,
            }}
          >
            <ItemContent className="min-w-0">
              <ItemTitle className="flex items-center gap-1 truncate leading-snug">
                {thread.name}
                {isRunning ? (
                  <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-400" />
                ) : null}
              </ItemTitle>

              <ItemContent className="text-muted-foreground truncate text-[10px] leading-snug">
                {formatRelative(thread.lastActivityAt, now)}
              </ItemContent>
            </ItemContent>
          </Link>
        </Item>
      </ContextMenuTrigger>

      <ContextMenuContent>
        <ContextMenuItem onSelect={onRequestRename}>
          <PencilIcon /> Rename
        </ContextMenuItem>
        <ContextMenuItem variant="destructive" onSelect={onRequestDelete}>
          <Trash2Icon /> Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

const formatRelative = (date: Date, nowMs: number): string => {
  const ms = nowMs - date.getTime();
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
};
