import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";

import { Button } from "@/renderer/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/renderer/components/ui/card";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { rpc } from "@/renderer/lib/rpc";

import { ThreadList } from "./thread-list";

export const ThreadSidebar = () => {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId;
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const createMutation = useMutation({
    mutationFn: (input: { workspaceId: string }) =>
      rpc("workspace.thread.create", input),
    onSuccess: async (thread) => {
      await queryClient.invalidateQueries({
        queryKey: ["threads", thread.workspaceId],
      });
      await navigate({
        to: "/workspaces/$workspaceId/threads/$threadId",
        params: {
          workspaceId: thread.workspaceId,
          threadId: thread.id,
        },
      });
    },
  });

  const handleCreate = () => {
    if (!workspaceId) return;
    createMutation.mutate({ workspaceId });
  };

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex h-6 items-center">
        <CardTitle className="flex-1">Threads</CardTitle>
        <CardAction className="-mr-2 self-center">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleCreate}
            disabled={!workspaceId || createMutation.isPending}
            aria-label="New thread"
            title="New thread"
          >
            <PlusIcon />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 px-1.5">
        <ScrollArea className="h-full">
          <ThreadList />
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
