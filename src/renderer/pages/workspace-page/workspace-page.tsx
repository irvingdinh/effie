import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { clsx } from "clsx";
import { AlertCircleIcon, SendHorizonalIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import { Card, CardContent } from "@/renderer/components/ui/card";
import { Field } from "@/renderer/components/ui/field";
import { Textarea } from "@/renderer/components/ui/textarea";
import { rpc, RpcError } from "@/renderer/lib/rpc";

export const WorkspacePage = () => {
  const { workspaceId } = useParams({ strict: false });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const mutation = useMutation({
    mutationFn: (content: string) =>
      rpc("workspace.thread.start", { workspaceId: workspaceId!, content }),
    onSuccess: async (data) => {
      setDraft("");
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
      void navigate({
        to: "/workspaces/$workspaceId/threads/$threadId",
        params: { workspaceId: workspaceId!, threadId: data.thread.id },
      });
    },
    onError: (err) => {
      setSubmitError(err instanceof RpcError ? err.message : String(err));
    },
  });

  useEffect(() => {
    textareaRef.current?.focus();
  }, [workspaceId]);

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 && !mutation.isPending;

  const submit = () => {
    if (!canSend) return;
    setSubmitError(null);
    mutation.mutate(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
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
    <Card className="flex h-full flex-col">
      <CardContent className="flex flex-1 items-center justify-center">
        <p className="text-muted-foreground text-xs">
          Start a new conversation.
        </p>
      </CardContent>

      <div
        className={clsx(
          "flex flex-col gap-2 p-2",
          "border-t border-t-neutral-100 dark:border-t-black",
        )}
      >
        {submitError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex flex-col gap-2"
        >
          <Field>
            <Textarea
              id="compose-prompt"
              ref={textareaRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Send a message…  (⌘ + Enter)"
            />
          </Field>

          <div className="flex">
            <div className="ml-auto">
              <Button type="submit" disabled={!canSend} aria-label="Send">
                <SendHorizonalIcon /> Send
              </Button>
            </div>
          </div>
        </form>
      </div>
    </Card>
  );
};
