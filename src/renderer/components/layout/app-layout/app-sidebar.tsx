import { MoreHorizontalIcon } from "lucide-react";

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
    <div className="flex min-w-64 flex-col gap-2">
      <Card className="flex-1/2">
        <CardHeader className="flex h-6 items-center">
          <CardTitle className="flex-1">Workspaces</CardTitle>

          <CardAction className="self-center">
            <Button variant="ghost" size="icon-sm">
              <MoreHorizontalIcon />
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent>
          <p>This is the Workspaces list</p>
        </CardContent>
      </Card>

      <Card className="flex-1/2">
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
