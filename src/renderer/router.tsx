import { QueryClient } from "@tanstack/react-query";
import {
  createHashHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";

import { AppLayout } from "./components/layout/app-layout";
import { ThreadPage } from "./pages/thread-page";
import { WelcomePage } from "./pages/welcome-page";
import { WorkspacePage } from "./pages/workspace-page";

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <AppLayout>
      <Outlet />
    </AppLayout>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: WelcomePage,
});

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workspaces/$workspaceId",
  component: () => <Outlet />,
});

const workspaceIndexRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/",
  component: WorkspacePage,
});

const threadRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/threads/$threadId",
  component: ThreadPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  workspaceRoute.addChildren([workspaceIndexRoute, threadRoute]),
]);

export const queryClient = new QueryClient();

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  context: { queryClient },
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
