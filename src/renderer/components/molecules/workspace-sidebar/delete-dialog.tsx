import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircleIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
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
import { rpc, RpcError } from "@/renderer/lib/rpc";
import { cn } from "@/renderer/lib/utils";
import type { Workspace } from "@/shared/rpc";

type DeleteWorkspaceDialogProps = {
  workspace: Workspace | null;
  onClose: () => void;
};

export const DeleteWorkspaceDialog = ({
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
          <AlertDialogTitle>Delete Workspace</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium">{workspace?.name}</span> will be
            removed from Effie. The folder on disk is not affected.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>

          <AlertDialogAction
            variant="destructive"
            disabled={mutation.isPending}
            onClick={(event) => {
              event.preventDefault();
              if (workspace) mutation.mutate(workspace.id);
            }}
            className={cn(
              "bg-destructive text-destructive-foreground hover:bg-destructive/90",
            )}
          >
            {mutation.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
