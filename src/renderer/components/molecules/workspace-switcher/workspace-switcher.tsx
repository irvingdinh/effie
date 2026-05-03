import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FolderOpenIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/renderer/components/ui/command";
import { rpc } from "@/renderer/lib/rpc";

export function WorkspaceSwitcher() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.metaKey && e.key === "n") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const { data: workspaces } = useQuery({
    queryKey: ["navigator"],
    queryFn: () => rpc("workspace.navigator.list", {}),
    enabled: open,
    select: (data) => data.workspaces,
  });

  const selectWorkspace = useCallback(
    (workspaceId: string) => {
      setOpen(false);
      navigate({ to: "/workspaces/$workspaceId", params: { workspaceId } });
    },
    [navigate],
  );

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Workspace Switcher"
      description="Switch between workspaces"
    >
      <Command>
        <CommandInput placeholder="Search workspaces..." />
        <CommandList>
          <CommandEmpty>No workspaces found.</CommandEmpty>
          {workspaces?.map((w) => (
            <CommandItem
              key={w.id}
              value={w.id}
              keywords={[w.name, w.cwd]}
              onSelect={() => selectWorkspace(w.id)}
            >
              <FolderOpenIcon />
              <div className="flex flex-col gap-0">
                <span>{w.name}</span>
                <span className="text-muted-foreground text-[0.6rem]">
                  {w.cwd}
                </span>
              </div>
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
