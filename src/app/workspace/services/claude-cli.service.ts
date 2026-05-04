import { Injectable, Logger } from "@nestjs/common";
import { type ChildProcess, spawn } from "child_process";

import { RpcError } from "@/app/rpc";
import { SettingsService } from "@/app/settings/services";
import chatSystemPromptTemplate from "@/app/workspace/templates/chat-system-prompt.hbs?raw";
import type { ContentBlock } from "@/shared/push";
import {
  DEFAULT_MODEL,
  DEFAULT_PERMISSION_MODE,
  rpcErrorCodes,
} from "@/shared/rpc";

import { TemplateService } from "./template.service";

export interface ClaudeCliStreamParams {
  prompt: string;
  cwd: string;
  sessionId?: string | null;
  model?: string | null;
  effort?: string | null;
  permissionMode?: string | null;
  onContentBlock: (block: ContentBlock) => void;
}

export interface ClaudeCliGenerateParams {
  prompt: string;
  cwd: string;
  model?: string;
  effort?: string;
}

export interface ClaudeCliStreamResult {
  sessionId: string;
  durationMs?: number;
  totalCostUsd?: number;
}

@Injectable()
export class ClaudeCliService {
  private readonly logger = new Logger(ClaudeCliService.name);

  constructor(
    private readonly templateService: TemplateService,
    private readonly settingsService: SettingsService,
  ) {}

  stream(params: ClaudeCliStreamParams): {
    child: ChildProcess;
    done: Promise<ClaudeCliStreamResult>;
  } {
    const args = this.buildArgs(params);
    const claudePath = this.settingsService.getClaudePath();
    const extraEnv = this.settingsService.getEnv();

    const child = spawn(claudePath, args, {
      cwd: params.cwd,
      env: { ...process.env, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const done = new Promise<ClaudeCliStreamResult>((resolve, reject) => {
      let buffer = "";
      let stderrBuf = "";
      let result: ClaudeCliStreamResult | null = null;

      child.stdout!.setEncoding("utf8");
      child.stderr!.setEncoding("utf8");

      child.stdout!.on("data", (chunk: string) => {
        buffer += chunk;
        const lines = buffer.split("\n");
        // WHY: last element is either empty (line ended with \n) or an
        // incomplete line that needs more data — keep it in the buffer.
        buffer = lines.pop()!;
        for (const line of lines) {
          if (!line.trim()) continue;
          this.processLine(line, params.onContentBlock, (r) => {
            result = r;
          });
        }
      });

      child.stderr!.on("data", (chunk: string) => {
        stderrBuf += chunk;
      });

      child.on("error", (err) => {
        reject(
          new RpcError(
            rpcErrorCodes.claudeCli,
            `Failed to spawn claude: ${err.message}`,
          ),
        );
      });

      child.on("close", (code) => {
        // WHY: process any remaining buffered content (last line without
        // trailing newline).
        if (buffer.trim()) {
          this.processLine(buffer, params.onContentBlock, (r) => {
            result = r;
          });
        }

        if (code !== 0) {
          const tail =
            stderrBuf.trim() || "(no stderr output — check claude logs)";
          reject(
            new RpcError(
              rpcErrorCodes.claudeCli,
              `claude exited ${code}: ${tail.slice(0, 2000)}`,
            ),
          );
          return;
        }

        if (stderrBuf.trim().length > 0) {
          this.logger.warn(`claude stderr (exit 0): ${stderrBuf.trim()}`);
        }

        if (!result) {
          reject(
            new RpcError(
              rpcErrorCodes.claudeCli,
              "claude stream did not emit a result event.",
            ),
          );
          return;
        }

        resolve(result);
      });
    });

    return { child, done };
  }

  async generateText(params: ClaudeCliGenerateParams): Promise<string> {
    const claudePath = this.settingsService.getClaudePath();
    const extraEnv = this.settingsService.getEnv();
    const model = params.model ?? "claude-haiku-4-5";
    const effort = params.effort;

    const args = [
      "--print",
      "--output-format",
      "text",
      "--model",
      model,
      ...(effort ? ["--effort", effort] : []),
      "--",
      params.prompt,
    ];

    return new Promise<string>((resolve, reject) => {
      const child = spawn(claudePath, args, {
        cwd: params.cwd,
        env: { ...process.env, ...extraEnv },
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          child.kill("SIGTERM");
          reject(new Error("claude timed out after 30s"));
        }
      }, 30_000);

      child.stdout!.setEncoding("utf8");
      child.stderr!.setEncoding("utf8");
      child.stdout!.on("data", (chunk: string) => (stdout += chunk));
      child.stderr!.on("data", (chunk: string) => (stderr += chunk));

      child.on("error", (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(err);
        }
      });
      child.on("close", (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (code !== 0) {
          const detail = (stderr.trim() || stdout.trim()).slice(0, 500);
          reject(new Error(`claude exited ${code}: ${detail}`));
          return;
        }
        resolve(stdout.trim());
      });
    });
  }

  private processLine(
    line: string,
    onContentBlock: (block: ContentBlock) => void,
    onResult: (result: ClaudeCliStreamResult) => void,
  ): void {
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(line) as Record<string, unknown>;
    } catch {
      this.logger.warn(`Skipping malformed NDJSON line: ${line.slice(0, 200)}`);
      return;
    }

    if (event.type === "assistant") {
      const message = event.message as { content?: unknown[] } | undefined;
      if (message?.content && Array.isArray(message.content)) {
        for (const block of message.content) {
          const b = block as Record<string, unknown>;
          if (b.type === "text" && typeof b.text === "string") {
            onContentBlock({ type: "text", text: b.text });
          } else if (
            b.type === "tool_use" &&
            typeof b.id === "string" &&
            typeof b.name === "string"
          ) {
            onContentBlock({
              type: "tool_use",
              id: b.id,
              name: b.name,
              input: b.input,
            });
          }
        }
      }
    } else if (event.type === "user") {
      const message = event.message as { content?: unknown[] } | undefined;
      if (message?.content && Array.isArray(message.content)) {
        for (const block of message.content) {
          const b = block as Record<string, unknown>;
          if (b.type === "tool_result" && typeof b.tool_use_id === "string") {
            onContentBlock({
              type: "tool_result",
              tool_use_id: b.tool_use_id,
              content: b.content,
            });
          }
        }
      }
    } else if (event.type === "result") {
      // WHY: not checking event.is_error here — when Claude's API errors
      // mid-turn, the partial content blocks have already been streamed
      // and delivered to the renderer. Surfacing a separate error state
      // would discard that partial output. Revisit if users report silent
      // failures on is_error results.
      onResult({
        sessionId: event.session_id as string,
        durationMs: event.duration_ms as number | undefined,
        totalCostUsd: event.total_cost_usd as number | undefined,
      });
    }
  }

  private buildArgs(params: ClaudeCliStreamParams): string[] {
    const model = params.model ?? DEFAULT_MODEL;
    const permissionMode = params.permissionMode ?? DEFAULT_PERMISSION_MODE;

    const args: string[] = [
      "--print",
      "--output-format",
      "stream-json",
      "--model",
      model,
      "--permission-mode",
      permissionMode,
      ...(params.effort ? ["--effort", params.effort] : []),
      "--append-system-prompt",
      this.templateService.render(chatSystemPromptTemplate),
    ];
    if (params.sessionId) {
      args.push("--resume", params.sessionId);
    }
    args.push(params.prompt);
    return args;
  }
}
