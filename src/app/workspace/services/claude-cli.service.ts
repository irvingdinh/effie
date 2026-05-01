import { Injectable, Logger } from "@nestjs/common";
import { spawn } from "child_process";

import { RpcError } from "@/app/rpc";
import chatSystemPromptTemplate from "@/app/workspace/templates/chat-system-prompt.hbs?raw";
import { rpcErrorCodes } from "@/shared/rpc";

import { TemplateService } from "./template.service";

export interface ClaudeCliRunParams {
  prompt: string;
  cwd: string;
  sessionId?: string | null;
}

export interface ClaudeCliRunResult {
  assistantText: string;
  sessionId: string;
}

interface ClaudeResultEvent {
  type: "result";
  subtype?: string;
  is_error?: boolean;
  result?: string;
  session_id?: string;
}

// WHY: matches IDEA.md defaults until per-thread settings overrides land.
// `auto` is the safer of the two non-prompting permission modes (IDEA.md
// "Permission Modes"); both modes never gate the stream, but `auto` lets
// claude refuse genuinely-dangerous actions instead of running everything.
const DEFAULT_MODEL = "opus[1m]";
const DEFAULT_PERMISSION_MODE = "auto";

const MAX_LOG_OUTPUT_CHARS = 2_000;

// WHY: deferred to the streaming refactor (see IDEA.md _Streaming output_):
// non-streaming `--output-format json` returns the entire turn — including
// every assistant snapshot and tool call — buffered in memory before the
// `result` event arrives. A long, tool-heavy turn could plausibly hit
// tens of MB. The personal-tool stability bar tolerates this; the right
// fix is incremental parsing, which only makes sense once we move to
// `--output-format stream-json` to support live UI updates.
//
// WHY (no timeout / no cancellation): IDEA.md _Runtime Behavior_ "Stop /
// cancel" describes a future kill-the-process feature. Until that ships,
// a hung claude turn locks the thread until app restart. Acceptable for
// MVP per the user's "no fancy features yet" constraint.

@Injectable()
export class ClaudeCliService {
  private readonly logger = new Logger(ClaudeCliService.name);

  constructor(private readonly templateService: TemplateService) {}

  run(params: ClaudeCliRunParams): Promise<ClaudeCliRunResult> {
    const args = this.buildArgs(params);

    return new Promise<ClaudeCliRunResult>((resolve, reject) => {
      const child = spawn("claude", args, {
        cwd: params.cwd,
        env: process.env,
        // WHY: stdin is intentionally ignored — the prompt is a positional
        // arg, not piped, and claude --print closes promptly without it.
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdoutBuf = "";
      let stderrBuf = "";

      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        stdoutBuf += chunk;
      });
      child.stderr.on("data", (chunk: string) => {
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
        if (code !== 0) {
          const tail = stderrBuf.trim() || stdoutBuf.trim() || "(no output)";
          reject(
            new RpcError(
              rpcErrorCodes.claudeCli,
              `claude exited ${code}: ${truncate(tail, MAX_LOG_OUTPUT_CHARS)}`,
            ),
          );
          return;
        }

        // WHY: on a successful turn we discard stdout's transcript but
        // surface stderr as a warning — claude uses stderr for things
        // like deprecation notices and MCP-config issues that the user
        // may want to see in the dev-tools console.
        if (stderrBuf.trim().length > 0) {
          this.logger.warn(`claude stderr (exit 0): ${stderrBuf.trim()}`);
        }

        try {
          resolve(this.parseOutput(stdoutBuf));
        } catch (error) {
          if (error instanceof RpcError) {
            reject(error);
            return;
          }
          this.logger.error(
            `Unexpected error parsing claude output: ${String(error)}`,
          );
          reject(
            new RpcError(
              rpcErrorCodes.claudeCli,
              error instanceof Error ? error.message : "Unknown parse error",
            ),
          );
        }
      });
    });
  }

  private buildArgs(params: ClaudeCliRunParams): string[] {
    const args: string[] = [
      "--print",
      "--output-format",
      "json",
      "--model",
      DEFAULT_MODEL,
      "--permission-mode",
      DEFAULT_PERMISSION_MODE,
      "--append-system-prompt",
      this.templateService.render(chatSystemPromptTemplate),
    ];
    if (params.sessionId) {
      args.push("--resume", params.sessionId);
    }
    args.push(params.prompt);
    return args;
  }

  private parseOutput(raw: string): ClaudeCliRunResult {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.logger.error(
        `claude returned malformed JSON: ${truncate(raw, MAX_LOG_OUTPUT_CHARS)}`,
      );
      throw new RpcError(
        rpcErrorCodes.claudeCli,
        "claude returned malformed JSON output.",
      );
    }

    if (!Array.isArray(parsed)) {
      throw new RpcError(
        rpcErrorCodes.claudeCli,
        "claude output was not a JSON array as expected.",
      );
    }

    // WHY: `--output-format json` empirically emits a single `result`
    // event per invocation; `findLast` defends against a future where
    // multiple appear (e.g. retry-then-success), in which case the
    // terminal one is what we want.
    const result = parsed.findLast(
      (entry): entry is ClaudeResultEvent =>
        typeof entry === "object" &&
        entry !== null &&
        (entry as { type?: string }).type === "result",
    );
    if (!result) {
      throw new RpcError(
        rpcErrorCodes.claudeCli,
        "claude output did not include a `result` event.",
      );
    }

    if (result.is_error) {
      throw new RpcError(
        rpcErrorCodes.claudeCli,
        result.result || result.subtype || "claude reported an error.",
      );
    }

    // WHY: empty assistant text is allowed — a tool-only turn can
    // legitimately end with no natural-language summary. The renderer
    // shows an empty bubble; we don't surface this as an error.
    //
    // WHY (loss of intermediate text): `result.result` is only the final
    // assistant turn; per-tool narration that lived in `assistant`
    // events is dropped. IDEA.md _Rendering_ promises "tool calls /
    // results shown inline and collapsible," which requires consuming
    // the full event array — deferred to the streaming refactor.
    if (typeof result.result !== "string") {
      throw new RpcError(
        rpcErrorCodes.claudeCli,
        "claude `result` event was missing the assistant text.",
      );
    }
    if (
      typeof result.session_id !== "string" ||
      result.session_id.length === 0
    ) {
      throw new RpcError(
        rpcErrorCodes.claudeCli,
        "claude `result` event was missing `session_id`.",
      );
    }

    return {
      assistantText: result.result,
      sessionId: result.session_id,
    };
  }
}

const truncate = (s: string, max: number): string =>
  s.length <= max ? s : `${s.slice(0, max)}…`;
