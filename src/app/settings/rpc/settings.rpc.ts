import { Injectable, Logger } from "@nestjs/common";
import { execFile } from "child_process";
import { promisify } from "util";

import { RpcHandler } from "@/app/rpc";
import type { RpcRequest, RpcResponse } from "@/shared/rpc";

import { SettingsService } from "../services";

const execFileAsync = promisify(execFile);

// WHY: explicitly pass process.env so child processes inherit the PATH
// that fixPath() corrected at boot. Node's default is the same, but
// being explicit guards against refactors and documents the intent.
const EXEC_OPTS = { env: process.env, timeout: 5_000 };

@Injectable()
export class SettingsRpc {
  private readonly logger = new Logger(SettingsRpc.name);

  constructor(private readonly settingsService: SettingsService) {}

  @RpcHandler("settings.settings.get")
  get(): RpcResponse<"settings.settings.get"> {
    return this.settingsService.getSettings();
  }

  @RpcHandler("settings.settings.update")
  update(
    payload: RpcRequest<"settings.settings.update">,
  ): RpcResponse<"settings.settings.update"> {
    return this.settingsService.updateSettings(payload);
  }

  @RpcHandler("settings.health.check")
  async check(): Promise<RpcResponse<"settings.health.check">> {
    const configuredPath = this.settingsService.getClaudePath();
    let claudePath = configuredPath;

    // WHY: if the path is bare "claude" (no override), resolve the full
    // path so the health check card can show where the binary lives.
    if (configuredPath === "claude") {
      try {
        const { stdout } = await execFileAsync("which", ["claude"], EXEC_OPTS);
        claudePath = stdout.trim();
      } catch {
        return {
          claudePath: "claude",
          version: null,
          auth: null,
          error: "Claude CLI not found on PATH",
        };
      }
    }

    let version: string | null = null;
    let auth: {
      loggedIn: boolean;
      authMethod: string;
      apiProvider: string;
    } | null = null;
    let error: string | null = null;

    try {
      const { stdout } = await execFileAsync(
        claudePath,
        ["--version"],
        EXEC_OPTS,
      );
      version = stdout.trim();
    } catch (err) {
      error = `Failed to get version: ${err instanceof Error ? err.message : String(err)}`;
      return { claudePath, version, auth, error };
    }

    try {
      const { stdout } = await execFileAsync(
        claudePath,
        ["auth", "status"],
        EXEC_OPTS,
      );
      const parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
      auth = {
        loggedIn: Boolean(parsed.loggedIn),
        authMethod: String(parsed.authMethod ?? "unknown"),
        apiProvider: String(parsed.apiProvider ?? "unknown"),
      };
    } catch (err) {
      this.logger.warn(`auth status failed: ${String(err)}`);
      error = `Auth check failed: ${err instanceof Error ? err.message : String(err)}`;
    }

    return { claudePath, version, auth, error };
  }
}
