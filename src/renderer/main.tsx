import "../styles/globals.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ThemeProvider } from "./components/theme-provider";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <div className="p-4">
        <p>Lorem ipsum dolor sit amet</p>
      </div>
    </ThemeProvider>
  </StrictMode>,
);
