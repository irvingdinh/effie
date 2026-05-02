import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/renderer/components/ui/context-menu";
import { Item, ItemContent, ItemTitle } from "@/renderer/components/ui/item";
import { rpc } from "@/renderer/lib/rpc";
import { useTurnStore } from "@/renderer/stores/turn-store";
import type { Workspace } from "@/shared/rpc";

import { DeleteWorkspaceDialog } from "./delete-dialog";

export const WorkspaceList = () => {
  const [pendingDelete, setPendingDelete] = useState<Workspace | null>(null);

  const { data: workspaces } = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => rpc("workspace.workspace.list", {}),
  });

  return (
    <>
      {workspaces ? (
        workspaces.length > 0 ? (
          <div className="flex flex-col">
            {workspaces.map((ws) => (
              <WorkspaceRow
                key={ws.id}
                workspace={ws}
                onRequestDelete={() => setPendingDelete(ws)}
              />
            ))}
          </div>
        ) : (
          <EmptyState />
        )
      ) : null}

      <DeleteWorkspaceDialog
        workspace={pendingDelete}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
};

const EmptyState = () => (
  <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-1 p-4 text-center text-xs">
    <p>No workspaces yet.</p>
    <p>
      Click <span className="font-medium">+</span> to create one.
    </p>
  </div>
);

type WorkspaceRowProps = {
  workspace: Workspace;
  onRequestDelete: () => void;
};

const WorkspaceRow = ({ workspace, onRequestDelete }: WorkspaceRowProps) => {
  const params = useParams({ strict: false });
  const isActive = params.workspaceId === workspace.id;
  const isRunning = useTurnStore((s) => s.isWorkspaceActive(workspace.id));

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
            to="/workspaces/$workspaceId"
            params={{ workspaceId: workspace.id }}
          >
            <ItemContent className="min-w-0">
              <ItemTitle className="flex items-center gap-1 truncate leading-snug">
                {workspace.name}
                {isRunning ? (
                  <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-400" />
                ) : null}
              </ItemTitle>

              <ItemContent className="text-muted-foreground truncate text-[10px] leading-snug">
                {workspace.cwd}
              </ItemContent>
            </ItemContent>
          </Link>
        </Item>
      </ContextMenuTrigger>

      <ContextMenuContent>
        <ContextMenuItem variant="destructive" onSelect={onRequestDelete}>
          <Trash2Icon /> Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
