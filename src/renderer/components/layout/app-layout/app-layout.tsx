import { ReactNode } from "react";

import { AppAside } from "@/renderer/components/layout/app-layout/app-aside";
import { AppFooter } from "@/renderer/components/layout/app-layout/app-footer";
import { AppHeader } from "@/renderer/components/layout/app-layout/app-header";
import { AppSidebar } from "@/renderer/components/layout/app-layout/app-sidebar";
import { QuickNavigator } from "@/renderer/components/molecules/quick-navigator";
import { WorkspaceSwitcher } from "@/renderer/components/molecules/workspace-switcher";

export const AppLayout = ({ children }: { children: ReactNode }) => {
  return (
    <div className="flex h-svh flex-col">
      <AppHeader />

      <div className="flex min-h-0 flex-1 gap-1 px-2">
        <AppSidebar />

        <div className="flex min-h-0 flex-1 gap-1">
          <main className="min-h-0 min-w-0 flex-1/3">{children}</main>

          <AppAside />
        </div>
      </div>

      <AppFooter />

      <QuickNavigator />
      <WorkspaceSwitcher />
    </div>
  );
};
