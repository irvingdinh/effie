import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { FolderOpenIcon, MessageSquareIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/renderer/components/ui/command";
import { rpc } from "@/renderer/lib/rpc";

type NavigatorItem =
  | { type: "workspace"; id: string; name: string; cwd: string; at: number }
  | {
      type: "thread";
      id: string;
      workspaceId: string;
      name: string;
      workspaceName: string;
      at: number;
    };

export function QuickNavigator() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.metaKey && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const { data } = useQuery({
    queryKey: ["navigator"],
    queryFn: () => rpc("workspace.navigator.list", {}),
    enabled: open,
  });

  const items = useMemo((): NavigatorItem[] => {
    if (!data) return [];

    const latestActivity = new Map<string, number>();
    for (const t of data.threads) {
      const ts = new Date(t.lastActivityAt).getTime();
      if (!latestActivity.has(t.workspaceId)) {
        latestActivity.set(t.workspaceId, ts);
      }
    }

    const workspaceItems: NavigatorItem[] = data.workspaces.map((w) => ({
      type: "workspace",
      id: w.id,
      name: w.name,
      cwd: w.cwd,
      at: latestActivity.get(w.id) ?? 0,
    }));

    const threadItems: NavigatorItem[] = data.threads.map((t) => ({
      type: "thread",
      id: t.id,
      workspaceId: t.workspaceId,
      name: t.name,
      workspaceName: t.workspaceName,
      at: new Date(t.lastActivityAt).getTime(),
    }));

    return [...workspaceItems, ...threadItems].sort((a, b) => b.at - a.at);
  }, [data]);

  const onSelect = useCallback(
    (item: NavigatorItem) => {
      setOpen(false);
      if (item.type === "workspace") {
        navigate({ to: "/workspaces/$workspaceId", params: { workspaceId: item.id } });
      } else {
        navigate({
          to: "/workspaces/$workspaceId/threads/$threadId",
          params: { workspaceId: item.workspaceId, threadId: item.id },
        });
      }
    },
    [navigate],
  );

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Quick Navigator"
      description="Switch between workspaces and threads"
    >
      <Command>
        <CommandInput placeholder="Search..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {items.map((item) =>
            item.type === "workspace" ? (
              <CommandItem
                key={`ws-${item.id}`}
                value={item.id}
                keywords={[item.name, item.cwd]}
                onSelect={() => onSelect(item)}
              >
                <FolderOpenIcon />
                <div className="flex flex-col gap-0">
                  <span>{item.name}</span>
                  <span className="text-muted-foreground text-[0.6rem]">
                    {item.cwd}
                  </span>
                </div>
              </CommandItem>
            ) : (
              <CommandItem
                key={`th-${item.id}`}
                value={item.id}
                keywords={[item.name, item.workspaceName]}
                onSelect={() => onSelect(item)}
              >
                <MessageSquareIcon />
                <div className="flex flex-col gap-0">
                  <span>{item.name}</span>
                  <span className="text-muted-foreground text-[0.6rem]">
                    {item.workspaceName}
                  </span>
                </div>
              </CommandItem>
            ),
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
