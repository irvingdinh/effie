import { useMutation, useQueryClient } from "@tanstack/react-query";
import { clsx } from "clsx";
import { AlertCircleIcon, SendHorizonalIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import { Field } from "@/renderer/components/ui/field";
import { Textarea } from "@/renderer/components/ui/textarea";
import { rpc, RpcError } from "@/renderer/lib/rpc";
import { useTurnStore } from "@/renderer/stores/turn-store";

export const PromptInput = ({
  threadId,
  workspaceId,
}: {
  threadId: string;
  workspaceId: string;
}) => {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const turnStatus = useTurnStore((s) => s.getStatus(threadId));
  const isInProgress = turnStatus === "in_progress";

  const mutation = useMutation({
    mutationFn: (content: string) =>
      rpc("workspace.message.send", { threadId, content }),
    onSuccess: async () => {
      setDraft("");
      await queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
    },
    onError: (err) => {
      setSubmitError(err instanceof RpcError ? err.message : String(err));
      void queryClient.invalidateQueries({ queryKey: ["messages", threadId] });
    },
  });

  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId]);

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 && !isInProgress;

  const submit = () => {
    if (!canSend) return;
    setSubmitError(null);
    mutation.mutate(trimmed);
  };

  const handleStop = () => {
    void rpc("workspace.message.stop", { threadId });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  };

  return (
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
            id="prompt"
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Send a message…  (⌘ + Enter)"
          />
        </Field>

        <div className="flex">
          <div className="ml-auto">
            {isInProgress ? (
              <Button
                type="button"
                variant="destructive"
                onClick={handleStop}
                aria-label="Stop"
              >
                <SquareIcon /> Stop
              </Button>
            ) : (
              <Button type="submit" disabled={!canSend} aria-label="Send">
                <SendHorizonalIcon /> Send
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
