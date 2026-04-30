import { useQuery } from "@tanstack/react-query";
import { MoreHorizontalIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/renderer/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/renderer/components/ui/dropdown-menu";
import { rpc } from "@/renderer/lib/rpc";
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
          <div className="flex flex-col gap-1">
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
  return (
    <div className="group/row hover:bg-muted/60 flex items-center gap-2 rounded-md py-1 pr-1 pl-2">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-xs leading-snug font-medium">
          {workspace.name}
        </p>
        <p
          className="text-muted-foreground truncate text-[10px] leading-snug"
          title={workspace.cwd}
        >
          {workspace.cwd}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Workspace actions"
            className="text-muted-foreground hover:text-foreground shrink-0 opacity-70 group-focus-within/row:opacity-100 group-hover/row:opacity-100 data-[state=open]:opacity-100"
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onSelect={onRequestDelete}>
            <Trash2Icon />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
