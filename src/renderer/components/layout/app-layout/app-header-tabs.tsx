import {
  BadgeInfoIcon,
  FolderIcon,
  GitGraphIcon,
  SquareTerminalIcon,
} from "lucide-react";
import { type CSSProperties } from "react";

import { Tabs, TabsList, TabsTrigger } from "@/renderer/components/ui/tabs";
import { type AsideTab, useAsideStore } from "@/renderer/stores/aside-store";

export const AppHeaderTabs = () => {
  const activeTab = useAsideStore((s) => s.activeTab);
  const setActiveTab = useAsideStore((s) => s.setActiveTab);

  return (
    <div
      className="flex gap-2 pr-2"
      style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
    >
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as AsideTab)}
      >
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
