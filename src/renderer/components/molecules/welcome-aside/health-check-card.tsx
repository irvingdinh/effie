import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";

import { Button } from "@/renderer/components/ui/button";
import { Skeleton } from "@/renderer/components/ui/skeleton";
import { rpc } from "@/renderer/lib/rpc";

export const HealthCheckCard = () => {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["settings", "health"],
    queryFn: () => rpc("settings.health.check", {}),
    refetchOnWindowFocus: false,
  });

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["settings", "health"] });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold">Claude CLI</h3>
        <Button variant="ghost" size="icon-xs" onClick={handleRefresh}>
          <RefreshCwIcon />
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : data ? (
        <div className="space-y-1">
          <StatusRow
            label="Path"
            value={data.claudePath}
            ok={data.version !== null}
          />
          <StatusRow
            label="Version"
            value={data.version ?? "Not found"}
            ok={data.version !== null}
          />
          <StatusRow
            label="Auth"
            value={
              data.auth
                ? data.auth.loggedIn
                  ? `Logged in (${data.auth.authMethod})`
                  : "Not logged in"
                : "Unknown"
            }
            ok={data.auth?.loggedIn ?? false}
          />
          {data.error ? (
            <p className="text-destructive text-xs">{data.error}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

const StatusRow = ({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) => (
  <div className="flex items-center gap-2 text-xs">
    <span className={ok ? "text-green-500" : "text-destructive"}>
      {ok ? "✓" : "✗"}
    </span>
    <span className="text-muted-foreground w-14 shrink-0">{label}</span>
    <span className="truncate font-mono">{value}</span>
  </div>
);
