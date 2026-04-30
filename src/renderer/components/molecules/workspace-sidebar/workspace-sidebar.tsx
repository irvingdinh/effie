import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/renderer/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/renderer/components/ui/card";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";

import { CreateWorkspaceDialog } from "./create-dialog";
import { WorkspaceList } from "./workspace-list";

export const WorkspaceSidebar = () => {
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex h-6 items-center">
        <CardTitle className="flex-1">Workspaces</CardTitle>
        <CardAction className="self-center">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setCreateOpen(true)}
            aria-label="New workspace"
            title="New workspace"
          >
            <PlusIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 overflow-hidden px-1">
        <ScrollArea className="h-full">
          <WorkspaceList />
        </ScrollArea>
      </CardContent>

      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} />
    </Card>
  );
};
