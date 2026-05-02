import "reflect-metadata";

import { execFileSync } from "node:child_process";
import path from "node:path";

import { NestFactory } from "@nestjs/core";
import { app, BrowserWindow, nativeTheme } from "electron";
import started from "electron-squirrel-startup";

import { AppModule } from "@/app/app.module";
import { PushService } from "@/app/core/services/push.service";
import { TurnRegistryService } from "@/app/workspace/services/turn-registry.service";

// WHY: when Electron is launched from Finder/Dock on macOS, it inherits a
// minimal PATH that doesn't include common install locations for `claude`
// (e.g. ~/.local/bin, /opt/homebrew/bin). Resolve PATH from a login shell
// so child_process.spawn("claude", ...) finds the binary. No-op on
// non-macOS or if the shell call fails.
//
// Caveat: this runs synchronously and can stall startup up to ~2s on
// chunky shell rc files (oh-my-zsh, nvm init, etc.). Acceptable for MVP;
// the alternative (async fix on first claude invocation) is a bigger
// rewrite for a problem most users won't notice.
const fixPath = (): void => {
  if (process.platform !== "darwin") return;
  const userShell = process.env.SHELL || "/bin/zsh";
  try {
    const result = execFileSync(userShell, ["-ilc", 'echo -n "$PATH"'], {
      encoding: "utf8",
      timeout: 2_000,
    });
    const trimmed = result.trim();
    // WHY: defend against rc files that print banners before the echo —
    // a real PATH always starts with `/` and contains `:` (multiple
    // entries). Anything else is garbage and we fall back to Electron's
    // default PATH.
    if (trimmed.startsWith("/") && trimmed.includes(":")) {
      process.env.PATH = trimmed;
    } else if (trimmed.length > 0) {
      console.warn(
        `[fixPath] ignoring unexpected shell output: ${trimmed.slice(0, 80)}…`,
      );
    }
  } catch (error) {
    // WHY: log instead of swallowing silently — the symptom is "claude
    // CLI not found" later, and a startup breadcrumb pointing here saves
    // an hour of debugging.
    console.warn(`[fixPath] failed to resolve shell PATH: ${String(error)}`);
  }
};
fixPath();

if (started) app.quit();

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#000000" : "#ffffff",
    titleBarStyle: "hidden",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  return mainWindow;
};

app.on("ready", async () => {
  const mainWindow = createWindow();
  const nestApp = await NestFactory.createApplicationContext(AppModule);

  nestApp.get(PushService).attach(mainWindow.webContents);

  app.on("before-quit", () => {
    nestApp.get(TurnRegistryService).cancelAll();
  });
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
