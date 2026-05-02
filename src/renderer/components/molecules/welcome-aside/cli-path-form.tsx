import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/renderer/components/ui/button";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import { rpc } from "@/renderer/lib/rpc";

export const CliPathForm = () => {
  const queryClient = useQueryClient();

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: () => rpc("settings.settings.get", {}),
  });

  const { data: health } = useQuery({
    queryKey: ["settings", "health"],
    queryFn: () => rpc("settings.health.check", {}),
    refetchOnWindowFocus: false,
  });

  const [path, setPath] = useState<string | null>(null);

  const currentPath = path ?? settings?.claude.path ?? "";
  const detectedPath = health?.claudePath ?? "";
  const isDirty = currentPath !== (settings?.claude.path ?? "");

  const mutation = useMutation({
    mutationFn: (newPath: string) => {
      const updated = {
        claude: { path: newPath || undefined },
        env: settings?.env ?? {},
      };
      return rpc("settings.settings.update", updated);
    },
    onSuccess: () => {
      setPath(null);
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      void queryClient.invalidateQueries({ queryKey: ["settings", "health"] });
    },
  });

  const handleSave = () => {
    mutation.mutate(currentPath);
  };

  const handleReset = () => {
    mutation.mutate("");
  };

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold">CLI Path</h3>
      <div className="space-y-1">
        <Label className="text-muted-foreground text-[10px]">
          Override the auto-detected path. Leave empty to use PATH resolution.
        </Label>
        <Input
          value={currentPath}
          onChange={(e) => setPath(e.target.value)}
          placeholder={detectedPath || "/path/to/claude"}
        />
        {detectedPath && !currentPath ? (
          <p className="text-muted-foreground text-[10px]">
            Detected: {detectedPath}
          </p>
        ) : null}
      </div>
      <div className="flex gap-1">
        <Button
          size="sm"
          onClick={handleSave}
          disabled={!isDirty || mutation.isPending}
        >
          Save
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleReset}
          disabled={!settings?.claude.path || mutation.isPending}
        >
          Reset
        </Button>
      </div>
    </div>
  );
};
