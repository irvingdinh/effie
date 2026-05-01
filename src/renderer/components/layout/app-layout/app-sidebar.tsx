import { ThreadSidebar } from "@/renderer/components/molecules/thread-sidebar";
import { WorkspaceSidebar } from "@/renderer/components/molecules/workspace-sidebar";

export const AppSidebar = () => {
  return (
    <div className="flex w-64 flex-col gap-1">
      <div className="min-h-0 flex-1/2">
        <WorkspaceSidebar />
      </div>

      <div className="min-h-0 flex-1/2">
        <ThreadSidebar />
      </div>
    </div>
  );
};
