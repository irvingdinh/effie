import { clsx } from "clsx";
import { AlertCircleIcon, SendHorizonalIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import { Field } from "@/renderer/components/ui/field";
import { Textarea } from "@/renderer/components/ui/textarea";

interface PromptInputProps {
  onSubmit: (content: string) => Promise<void>;
  isPending?: boolean;
  isStreaming?: boolean;
  onStop?: () => void;
  error?: string | null;
  autoFocusKey?: string;
}

export const PromptInput = ({
  onSubmit,
  isPending = false,
  isStreaming = false,
  onStop,
  error: externalError = null,
  autoFocusKey,
}: PromptInputProps) => {
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, [autoFocusKey]);

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 && !isPending && !isStreaming;

  const submit = async () => {
    if (!canSend) return;
    setSubmitError(null);
    try {
      await onSubmit(trimmed);
      setDraft("");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setSubmitError(message);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void submit();
    }
  };

  const displayedError = externalError ?? submitError;

  return (
    <div
      className={clsx(
        "flex flex-col gap-2 p-2",
        "border-t border-t-neutral-100 dark:border-t-black",
      )}
    >
      {displayedError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{displayedError}</AlertDescription>
        </Alert>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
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
            {isStreaming && onStop ? (
              <Button
                type="button"
                variant="destructive"
                onClick={onStop}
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
