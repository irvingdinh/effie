import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircleIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/renderer/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/renderer/components/ui/field";
import { Input } from "@/renderer/components/ui/input";
import { rpc, RpcError } from "@/renderer/lib/rpc";
import { type Thread, THREAD_NAME_MAX_LENGTH } from "@/shared/rpc";

const formSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name can't be empty.")
    .max(THREAD_NAME_MAX_LENGTH),
});

type FormValues = z.infer<typeof formSchema>;

type RenameThreadDialogProps = {
  thread: Thread | null;
  workspaceId: string;
  onClose: () => void;
};

export const RenameThreadDialog = ({
  thread,
  workspaceId,
  onClose,
}: RenameThreadDialogProps) => {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "" },
    mode: "onSubmit",
  });

  useEffect(() => {
    if (thread) {
      form.reset({ name: thread.name });
      setSubmitError(null);
    }
  }, [thread, form]);

  const mutation = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      rpc("workspace.thread.rename", input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["threads", workspaceId],
      });
      onClose();
    },
    onError: (err) => {
      setSubmitError(err instanceof RpcError ? err.message : String(err));
    },
  });

  const handleSubmit = form.handleSubmit((values) => {
    if (!thread) return;
    setSubmitError(null);
    mutation.mutate({ id: thread.id, name: values.name });
  });

  return (
    <Dialog
      open={thread !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="contents">
          <DialogHeader>
            <DialogTitle>Rename Thread</DialogTitle>
          </DialogHeader>

          <FieldGroup>
            {submitError ? (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            ) : null}

            <Field>
              <FieldLabel>Name</FieldLabel>
              <Input
                {...form.register("name")}
                placeholder="Thread name"
                maxLength={THREAD_NAME_MAX_LENGTH}
                autoComplete="off"
                autoFocus
              />
              {form.formState.errors.name ? (
                <FieldError>{form.formState.errors.name.message}</FieldError>
              ) : null}
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
