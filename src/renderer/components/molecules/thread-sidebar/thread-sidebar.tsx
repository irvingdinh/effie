import { useNavigate, useParams } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";

import { Button } from "@/renderer/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/renderer/components/ui/card";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";

import { ThreadList } from "./thread-list";

export const ThreadSidebar = () => {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId;
  const navigate = useNavigate();

  const handleNew = () => {
    if (!workspaceId) return;
    void navigate({
      to: "/workspaces/$workspaceId",
      params: { workspaceId },
    });
  };

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex h-6 items-center">
        <CardTitle className="flex-1">Threads</CardTitle>
        <CardAction className="-mr-2 self-center">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleNew}
            disabled={!workspaceId}
            aria-label="New thread"
            title="New thread"
          >
            <PlusIcon />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 px-1.5">
        <ScrollArea className="h-full">
          <ThreadList />
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
