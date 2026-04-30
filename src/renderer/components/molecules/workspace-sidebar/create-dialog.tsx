import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircleIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { FolderPicker } from "@/renderer/components/molecules/folder-picker";
import { Alert, AlertDescription } from "@/renderer/components/ui/alert";
import { Button } from "@/renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { WORKSPACE_NAME_MAX_LENGTH } from "@/shared/rpc";

const formSchema = z.object({
  cwd: z.string().min(1, "Pick a folder."),
  name: z
    .string()
    .trim()
    .min(1, "Name can't be empty.")
    .max(WORKSPACE_NAME_MAX_LENGTH),
});

type FormValues = z.infer<typeof formSchema>;

type CreateWorkspaceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export const CreateWorkspaceDialog = ({
  open,
  onOpenChange,
}: CreateWorkspaceDialogProps) => {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Tracks whether the user has manually edited the name field. Until they
  // do, picking a folder auto-fills the name with that folder's basename.
  // After the first manual edit, the name is owned by the user and we stop
  // overwriting it.
  const [nameTouched, setNameTouched] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { cwd: "", name: "" },
    mode: "onSubmit",
  });

  useEffect(() => {
    if (open) {
      form.reset({ cwd: "", name: "" });
      setNameTouched(false);
      setSubmitError(null);
    }
  }, [open, form]);

  const handleCwdChange = (value: string) => {
    form.setValue("cwd", value, { shouldValidate: false });
    if (!nameTouched) {
      // Posix-style basename split: Effie is macOS-first per agents/IDEA.md.
      const basename = value.split("/").filter(Boolean).pop() ?? "";
      form.setValue("name", basename.slice(0, WORKSPACE_NAME_MAX_LENGTH), {
        shouldValidate: false,
      });
    }
  };

  const mutation = useMutation({
    mutationFn: (input: FormValues) => rpc("workspace.workspace.create", input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      onOpenChange(false);
    },
    onError: (err) => {
      setSubmitError(err instanceof RpcError ? err.message : String(err));
    },
  });

  const handleSubmit = form.handleSubmit((values) => {
    setSubmitError(null);
    mutation.mutate(values);
  });

  const cwd = form.watch("cwd");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="contents">
          <DialogHeader>
            <DialogTitle>New workspace</DialogTitle>
            <DialogDescription>
              Pick a folder for this workspace. Effie runs Claude Code rooted at
              this path.
            </DialogDescription>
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
                {...form.register("name", {
                  onChange: () => setNameTouched(true),
                })}
                placeholder="Workspace name"
                maxLength={WORKSPACE_NAME_MAX_LENGTH}
                autoComplete="off"
              />
              {form.formState.errors.name ? (
                <FieldError>{form.formState.errors.name.message}</FieldError>
              ) : null}
            </Field>

            <Field>
              <FieldLabel>Working Directory</FieldLabel>
              <FolderPicker value={cwd} onChange={handleCwdChange} />
              {form.formState.errors.cwd ? (
                <FieldError>{form.formState.errors.cwd.message}</FieldError>
              ) : null}
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Creating…" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
