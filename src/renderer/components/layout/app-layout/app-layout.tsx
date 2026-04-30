import { ReactNode } from "react";

import { AppAside } from "@/renderer/components/layout/app-layout/app-aside";
import { AppFooter } from "@/renderer/components/layout/app-layout/app-footer";
import { AppHeader } from "@/renderer/components/layout/app-layout/app-header";
import { AppSidebar } from "@/renderer/components/layout/app-layout/app-sidebar";

export const AppLayout = ({ children }: { children: ReactNode }) => {
  return (
    <div className="flex h-svh flex-col">
      <AppHeader />

      <div className="flex flex-1 gap-2 px-2">
        <AppSidebar />

        <div className="flex flex-1 gap-2">
          <main className="flex-1/3">{children}</main>

          <AppAside />
        </div>
      </div>

      <AppFooter />
    </div>
  );
};
