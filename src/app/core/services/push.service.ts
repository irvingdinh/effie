import { Injectable } from "@nestjs/common";
import type { WebContents } from "electron";

import type { PushEvent } from "@/shared/push";
import { PUSH_CHANNEL } from "@/shared/push";

@Injectable()
export class PushService {
  private webContents: WebContents | null = null;

  attach(wc: WebContents): void {
    this.webContents = wc;
  }

  send(event: PushEvent): void {
    if (!this.webContents || this.webContents.isDestroyed()) return;
    this.webContents.send(PUSH_CHANNEL, event);
  }
}
