import "reflect-metadata";

import path from "node:path";

import { NestFactory } from "@nestjs/core";
import { app, BrowserWindow, nativeTheme } from "electron";
import started from "electron-squirrel-startup";

import { AppModule } from "@/app/app.module";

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
};

app.on("ready", async () => {
  createWindow();
  await NestFactory.createApplicationContext(AppModule);
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
