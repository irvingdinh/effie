import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";

import { DirectoryTree } from "@/renderer/components/molecules/directory-tree";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/renderer/components/ui/alert-dialog";
import { Button } from "@/renderer/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/renderer/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/renderer/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/renderer/components/ui/dropdown-menu";
import { Input } from "@/renderer/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/renderer/components/ui/item";
import { Label } from "@/renderer/components/ui/label";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { Skeleton } from "@/renderer/components/ui/skeleton";
import { rpc, RpcError } from "@/renderer/lib/rpc";
import { cn } from "@/renderer/lib/utils";
import { type Workspace, WORKSPACE_NAME_MAX_LENGTH } from "@/shared/rpc";

export const WorkspaceSidebar = () => {
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Workspace | null>(null);

  const { data: workspaces, isLoading } = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => rpc("workspace.workspace.list", {}),
  });

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex h-6 items-center">
        <CardTitle className="flex-1">Workspaces</CardTitle>
        <CardAction className="self-center">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setCreateOpen(true)}
            aria-label="New workspace"
            title="New workspace"
          >
            <PlusIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 overflow-hidden px-1">
        <ScrollArea className="h-full">
          {isLoading ? (
            <SidebarSkeleton />
          ) : workspaces && workspaces.length > 0 ? (
            <ItemGroup className="gap-0.5">
              {workspaces.map((ws) => (
                <WorkspaceRow
                  key={ws.id}
                  workspace={ws}
                  onRequestDelete={() => setPendingDelete(ws)}
                />
              ))}
            </ItemGroup>
          ) : (
            <EmptyState />
          )}
        </ScrollArea>
      </CardContent>

      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
      <DeleteWorkspaceDialog
        workspace={pendingDelete}
        onClose={() => setPendingDelete(null)}
      />
    </Card>
  );
};

const SidebarSkeleton = () => (
  <div className="space-y-2 p-2">
    {Array.from({ length: 3 }).map((_, i) => (
      <div key={i} className="space-y-1">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-2.5 w-32" />
      </div>
    ))}
  </div>
);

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
    <Item size="xs" className="group/item">
      <ItemContent>
        <ItemTitle className="truncate">{workspace.name}</ItemTitle>
        <ItemDescription className="truncate" title={workspace.cwd}>
          {workspace.cwd}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Workspace actions"
              className="opacity-0 transition-opacity group-focus-within/item:opacity-100 group-hover/item:opacity-100 data-[state=open]:opacity-100"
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
      </ItemActions>
    </Item>
  );
};

type CreateWorkspaceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const CreateWorkspaceDialog = ({
  open,
  onOpenChange,
}: CreateWorkspaceDialogProps) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [cwd, setCwd] = useState("");
  // Tracks whether the user has manually edited the name field. Until they
  // do, picking a folder auto-fills the name with that folder's basename.
  // After the first manual edit, the name is owned by the user and we stop
  // overwriting it.
  const [nameTouched, setNameTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setCwd("");
      setNameTouched(false);
      setError(null);
    }
  }, [open]);

  const handleCwdChange = (value: string) => {
    setCwd(value);
    if (!nameTouched) {
      // Posix-style basename split: Effie is macOS-first per agents/IDEA.md.
      const basename = value.split("/").filter(Boolean).pop() ?? "";
      setName(basename.slice(0, WORKSPACE_NAME_MAX_LENGTH));
    }
  };

  const handleNameChange = (value: string) => {
    setNameTouched(true);
    setName(value);
  };

  const mutation = useMutation({
    mutationFn: (input: { name: string; cwd: string }) =>
      rpc("workspace.workspace.create", input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      onOpenChange(false);
    },
    onError: (err) => {
      setError(err instanceof RpcError ? err.message : String(err));
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    mutation.mutate({ name: name.trim(), cwd });
  };

  const canSubmit =
    cwd.length > 0 && name.trim().length > 0 && !mutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New workspace</DialogTitle>
          <DialogDescription>
            Pick a folder for this workspace. Effie runs Claude Code rooted at
            this path.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="workspace-cwd">Folder</Label>
            <Input
              id="workspace-cwd"
              value={cwd}
              onChange={(e) => handleCwdChange(e.target.value)}
              placeholder="/absolute/path/to/folder"
              autoComplete="off"
              spellCheck={false}
            />
            <DirectoryTree
              selectedPath={cwd}
              onSelect={handleCwdChange}
              enableUpAffordance
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="workspace-name">Name</Label>
            <Input
              id="workspace-name"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Workspace name"
              maxLength={WORKSPACE_NAME_MAX_LENGTH}
              autoComplete="off"
            />
          </div>

          {error ? (
            <p className="text-destructive text-xs" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {mutation.isPending ? "Creating…" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

type DeleteWorkspaceDialogProps = {
  workspace: Workspace | null;
  onClose: () => void;
};

const DeleteWorkspaceDialog = ({
  workspace,
  onClose,
}: DeleteWorkspaceDialogProps) => {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (workspace) {
      setError(null);
    }
  }, [workspace]);

  const mutation = useMutation({
    mutationFn: (id: string) => rpc("workspace.workspace.delete", { id }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof RpcError ? err.message : String(err));
    },
  });

  return (
    <AlertDialog
      open={workspace !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete workspace?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium">{workspace?.name}</span> will be
            removed from Effie. The folder on disk is not affected.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className={cn(
              "bg-destructive text-destructive-foreground hover:bg-destructive/90",
            )}
            disabled={mutation.isPending}
            onClick={(event) => {
              event.preventDefault();
              if (workspace) mutation.mutate(workspace.id);
            }}
          >
            {mutation.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
