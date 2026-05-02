import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

import type { AppConfig } from "@/app/core/config/config";
import { type Settings, settingsSchema } from "@/shared/rpc";

@Injectable()
export class SettingsService {
  private readonly filePath: string;
  private cache: Settings | null = null;

  constructor(private readonly configService: ConfigService) {
    const dataDir = this.configService.get<AppConfig["data"]>("root.data")!.dir;
    this.filePath = join(dataDir, "settings.json");
  }

  getSettings(): Settings {
    if (this.cache) return this.cache;

    if (!existsSync(this.filePath)) {
      this.cache = settingsSchema.parse({});
      return this.cache;
    }
    try {
      const raw = readFileSync(this.filePath, "utf8");
      this.cache = settingsSchema.parse(JSON.parse(raw));
      return this.cache;
    } catch {
      this.cache = settingsSchema.parse({});
      return this.cache;
    }
  }

  updateSettings(incoming: Settings): Settings {
    const validated = settingsSchema.parse(incoming);
    if (!validated.claude.path) {
      validated.claude.path = undefined;
    }
    writeFileSync(this.filePath, JSON.stringify(validated, null, 2), "utf8");
    this.cache = validated;
    return validated;
  }

  getClaudePath(): string {
    return this.getSettings().claude.path || "claude";
  }

  getEnv(): Record<string, string> {
    return this.getSettings().env;
  }
}
