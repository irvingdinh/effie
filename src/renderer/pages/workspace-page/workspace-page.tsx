import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";

import { PromptInput } from "@/renderer/components/molecules/prompt-input";
import { Card, CardContent } from "@/renderer/components/ui/card";
import { rpc } from "@/renderer/lib/rpc";
import type { ThreadSettings } from "@/shared/rpc";

export const WorkspacePage = () => {
  const { workspaceId } = useParams({ strict: false });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (vars: { content: string; settings: ThreadSettings }) =>
      rpc("workspace.thread.start", {
        workspaceId: workspaceId!,
        content: vars.content,
        settings: vars.settings,
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
      void navigate({
        to: "/workspaces/$workspaceId/threads/$threadId",
        params: { workspaceId: workspaceId!, threadId: data.thread.id },
      });
    },
  });

  const handleSubmit = async (
    content: string,
    settings: ThreadSettings,
  ): Promise<void> => {
    await mutation.mutateAsync({ content, settings });
  };

  if (!workspaceId) {
    return (
      <Card className="h-full">
        <CardContent className="text-muted-foreground flex h-full items-center justify-center text-center text-xs">
          <p>Select a workspace to get started.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col gap-0 py-0">
      <div className="flex flex-1 items-center justify-center">
        <p className="text-muted-foreground text-xs">
          Start a new conversation.
        </p>
      </div>

      <PromptInput
        onSubmit={handleSubmit}
        isPending={mutation.isPending}
        autoFocusKey={workspaceId}
      />
    </Card>
  );
};
