// This handler shows a native save dialog and writes a PNG file from a data URL.
// Used by the mermaid diagram export feature.
import { Injectable } from "@nestjs/common";
import { BrowserWindow, dialog } from "electron";
import { writeFile } from "fs/promises";

import { RpcHandler } from "@/app/rpc";
import type { RpcRequest, RpcResponse } from "@/shared/rpc";

@Injectable()
export class ExportRpc {
  @RpcHandler("renderer.export.png")
  async exportPng(
    payload: RpcRequest<"renderer.export.png">,
  ): Promise<RpcResponse<"renderer.export.png">> {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) {
      return { saved: false };
    }

    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: payload.suggestedName ?? "diagram.png",
      filters: [{ name: "PNG Image", extensions: ["png"] }],
    });

    if (canceled || !filePath) {
      return { saved: false };
    }

    const base64Data = payload.dataUrl.replace(/^data:image\/png;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");
    await writeFile(filePath, buffer);

    return { saved: true, path: filePath };
  }
}
