import { clsx } from "clsx";
import {
  AlertCircleIcon,
  ChevronDownIcon,
  SendHorizonalIcon,
  SquareIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/renderer/components/ui/dropdown-menu";
import { Field } from "@/renderer/components/ui/field";
import { Textarea } from "@/renderer/components/ui/textarea";
import type {
  ThreadEffort,
  ThreadModel,
  ThreadPermissionMode,
  ThreadSettings,
} from "@/shared/rpc";
import {
  DEFAULT_EFFORT,
  DEFAULT_MODEL,
  DEFAULT_PERMISSION_MODE,
  effortOptions,
  modelOptions,
  permissionModeOptions,
} from "@/shared/rpc";

interface PromptInputProps {
  onSubmit: (content: string, settings: ThreadSettings) => Promise<void>;
  isPending?: boolean;
  isStreaming?: boolean;
  onStop?: () => void;
  error?: string | null;
  autoFocusKey?: string;
  initialSettings?: Partial<ThreadSettings> | null;
}

export const PromptInput = ({
  onSubmit,
  isPending = false,
  isStreaming = false,
  onStop,
  error: externalError = null,
  autoFocusKey,
  initialSettings,
}: PromptInputProps) => {
  const [draft, setDraft] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [model, setModel] = useState<ThreadModel>(
    initialSettings?.model ?? DEFAULT_MODEL,
  );
  const [effort, setEffort] = useState<ThreadEffort>(
    initialSettings?.effort ?? DEFAULT_EFFORT,
  );
  const [permissionMode, setPermissionMode] = useState<ThreadPermissionMode>(
    initialSettings?.permissionMode ?? DEFAULT_PERMISSION_MODE,
  );

  useEffect(() => {
    if (initialSettings?.model) setModel(initialSettings.model);
    if (initialSettings?.effort) setEffort(initialSettings.effort);
    if (initialSettings?.permissionMode)
      setPermissionMode(initialSettings.permissionMode);
  }, [
    initialSettings?.model,
    initialSettings?.effort,
    initialSettings?.permissionMode,
  ]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, [autoFocusKey]);

  const trimmed = draft.trim();
  const canSend = trimmed.length > 0 && !isPending && !isStreaming;

  const submit = async () => {
    if (!canSend) return;
    setSubmitError(null);
    try {
      await onSubmit(trimmed, { model, effort, permissionMode });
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

        <div className="flex items-center gap-1">
          <SettingsDropdown
            value={model}
            options={modelOptions}
            onChange={(v) => setModel(v as ThreadModel)}
          />

          <SettingsDropdown
            value={effort}
            options={effortOptions}
            onChange={(v) => setEffort(v as ThreadEffort)}
          />

          <SettingsDropdown
            value={permissionMode}
            options={permissionModeOptions}
            onChange={(v) => setPermissionMode(v as ThreadPermissionMode)}
          />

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

function SettingsDropdown({
  value,
  options,
  onChange,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground gap-0.5 text-[10px]"
        >
          {value}
          <ChevronDownIcon className="size-3" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-auto">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              className="text-xs"
            >
              {option}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
