import { MoreHorizontalIcon } from "lucide-react";

import { WorkspaceSidebar } from "@/renderer/components/molecules/workspace-sidebar";
import { Button } from "@/renderer/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/renderer/components/ui/card";

export const AppSidebar = () => {
  return (
    <div className="flex w-64 flex-col gap-2">
      <div className="min-h-0 flex-1/2">
        <WorkspaceSidebar />
      </div>

      <Card className="min-h-0 flex-1/2">
        <CardHeader className="flex h-6 items-center">
          <CardTitle className="flex-1">Threads</CardTitle>

          <CardAction className="self-center">
            <Button variant="ghost" size="icon-sm">
              <MoreHorizontalIcon />
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent>
          <p>This is the Threads list</p>
        </CardContent>
      </Card>
    </div>
  );
};
