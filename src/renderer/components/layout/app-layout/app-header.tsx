import React from "react";

import { AppHeaderTabs } from "@/renderer/components/layout/app-layout/app-header-tabs";

export const AppHeader = () => {
  return (
    <div
      className="relative flex h-8 items-center"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <div className="pl-20">
        <p className="text-sm font-bold">Effie</p>
      </div>

      <div className="ml-auto">
        <AppHeaderTabs />
      </div>
    </div>
  );
};
