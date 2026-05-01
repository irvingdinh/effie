import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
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
import type { Thread } from "@/shared/rpc";

type DeleteThreadDialogProps = {
  thread: Thread | null;
  workspaceId: string;
  onClose: () => void;
};

export const DeleteThreadDialog = ({
  thread,
  workspaceId,
  onClose,
}: DeleteThreadDialogProps) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (thread) {
      setError(null);
    }
  }, [thread]);

  const mutation = useMutation({
    mutationFn: (id: string) => rpc("workspace.thread.delete", { id }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
      // If the deleted thread is the active route, fall back to the
      // workspace's empty-thread state instead of leaving a dead URL.
      if (params.threadId && thread && params.threadId === thread.id) {
        await navigate({
          to: "/workspaces/$workspaceId",
          params: { workspaceId },
        });
      }
      onClose();
    },
    onError: (err) => {
      setError(err instanceof RpcError ? err.message : String(err));
    },
  });

  return (
    <AlertDialog
      open={thread !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Thread</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium">{thread?.name}</span> will be removed
            from Effie.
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
              if (thread) mutation.mutate(thread.id);
            }}
          >
            {mutation.isPending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
