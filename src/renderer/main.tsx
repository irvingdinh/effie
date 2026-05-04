import "./styles/globals.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ThemeProvider } from "./components/theme-provider";
import { initHighlighter } from "./lib/highlighter";
import { initPushChannel } from "./lib/push";
import { queryClient, router } from "./router";

initHighlighter();

const cleanupPush = initPushChannel();
if (import.meta.hot) {
  import.meta.hot.dispose(() => cleanupPush());
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);

requestIdleCallback(() => {
  import("mermaid");
});
