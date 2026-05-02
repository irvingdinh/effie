import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/renderer/components/ui/button";
import { Input } from "@/renderer/components/ui/input";
import { rpc } from "@/renderer/lib/rpc";

interface EnvRow {
  key: string;
  value: string;
}

export const EnvVarsEditor = () => {
  const queryClient = useQueryClient();

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: () => rpc("settings.settings.get", {}),
  });

  const [rows, setRows] = useState<EnvRow[]>([]);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (settings && !initialized) {
      const entries = Object.entries(settings.env).map(([key, value]) => ({
        key,
        value,
      }));
      setRows(entries);
      setInitialized(true);
    }
  }, [settings, initialized]);

  const mutation = useMutation({
    mutationFn: (env: Record<string, string>) => {
      return rpc("settings.settings.update", {
        claude: settings?.claude ?? {},
        env,
      });
    },
    onSuccess: (data) => {
      // WHY: derive rows from the mutation response (the persisted state)
      // rather than resetting `initialized` and waiting for the query to
      // refetch. The latter races — stale cache data overwrites rows before
      // the refetch lands.
      const entries = Object.entries(data.env).map(([key, value]) => ({
        key,
        value,
      }));
      setRows(entries);
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      void queryClient.invalidateQueries({ queryKey: ["settings", "health"] });
    },
  });

  const handleAdd = () => {
    setRows([...rows, { key: "", value: "" }]);
  };

  const handleRemove = (index: number) => {
    setRows(rows.filter((_, i) => i !== index));
  };

  const handleChange = (index: number, field: "key" | "value", val: string) => {
    setRows(
      rows.map((row, i) => (i === index ? { ...row, [field]: val } : row)),
    );
  };

  const handleSave = () => {
    const env: Record<string, string> = {};
    for (const row of rows) {
      const key = row.key.trim();
      if (key) {
        env[key] = row.value;
      }
    }
    mutation.mutate(env);
  };

  const hasDuplicates = useMemo(() => {
    const keys = rows.map((r) => r.key.trim()).filter(Boolean);
    return new Set(keys).size !== keys.length;
  }, [rows]);

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold">Environment Variables</h3>

      <div className="space-y-1">
        {/* WHY: index key is acceptable — row count is ≤5, all inputs are
            controlled, and reorder is not supported. */}
        {rows.map((row, index) => (
          <div key={index} className="flex items-center gap-1">
            <Input
              className="flex-1 font-mono"
              placeholder="KEY"
              value={row.key}
              onChange={(e) => handleChange(index, "key", e.target.value)}
            />
            <Input
              className="flex-1 font-mono"
              placeholder="value"
              value={row.value}
              onChange={(e) => handleChange(index, "value", e.target.value)}
            />
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => handleRemove(index)}
            >
              <Trash2Icon />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" onClick={handleAdd}>
          <PlusIcon />
          Add variable
        </Button>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={mutation.isPending || hasDuplicates}
        >
          Save
        </Button>
      </div>

      {hasDuplicates ? (
        <p className="text-destructive text-[10px]">
          Duplicate keys detected. Please remove duplicates before saving.
        </p>
      ) : null}
    </div>
  );
};
