import {
  BadgeInfoIcon,
  FolderIcon,
  GitGraphIcon,
  SquareTerminalIcon,
} from "lucide-react";
import { type CSSProperties } from "react";

import { Tabs, TabsList, TabsTrigger } from "@/renderer/components/ui/tabs";

// This is the placeholder on how to control the aside content.
export const AppHeaderTabs = () => {
  return (
    <div
      className="flex gap-2 pr-2"
      style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
    >
      <Tabs>
        <TabsList className="bg-transparent">
          <TabsTrigger value="welcome">
            <BadgeInfoIcon />
          </TabsTrigger>

          <TabsTrigger value="files">
            <FolderIcon />
          </TabsTrigger>

          <TabsTrigger value="git">
            <GitGraphIcon />
          </TabsTrigger>

          <TabsTrigger value="terminal">
            <SquareTerminalIcon />
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
};
