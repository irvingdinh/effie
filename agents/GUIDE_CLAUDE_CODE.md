# Guide — Claude Code CLI Integration

Operational lessons from integrating with the `claude` CLI binary.
Read this before adding new CLI invocations or debugging spawn failures.

## CLI flags reference (subset Effie uses)

| Flag | Purpose | Values |
|------|---------|--------|
| `--print` | Non-interactive one-shot mode (no TUI) | — |
| `--output-format` | Output format | `text`, `json`, `stream-json` |
| `--model` | Model selector | `haiku`, `sonnet[1m]`, `opus[1m]` |
| `--effort` | Thinking effort / reasoning budget | `low`, `medium`, `high`, `xhigh`, `max` |
| `--permission-mode` | Tool-use permission gating | `auto`, `bypassPermissions` |
| `--append-system-prompt` | Text appended to system prompt | any string |
| `--resume` | Resume a previous session | session ID string |

## Common mistakes

### `--thinking-budget` does not exist

The flag for controlling reasoning effort is **`--effort`**, not
`--thinking-budget`. The CLI will exit 1 with:

```
error: unknown option '--thinking-budget'
Use: --effort low|medium|high|xhigh|max
```

### Use `--` before the prompt argument

The prompt (positional arg) may start with characters the arg parser
misinterprets. Always place `--` between flags and the prompt:

```
claude --print --output-format text --model haiku --effort low -- "the prompt"
```

### CLI errors may land on stdout, not stderr

When the CLI exits non-zero, check **both** stdout and stderr for the
error message. Some failure modes (auth errors, argument parsing) write
to stdout only.

### `--effort` is not supported on Haiku

Haiku does not support adaptive thinking. Passing `--effort` with model
`haiku` will fail with:

```
API Error: 400 "adaptive thinking is not supported on this model"
```

**Additionally**, the CLI may have thinking enabled globally in its
settings (e.g. user-level `settings.json`). When that happens, even
omitting `--effort` still fails for Haiku because the CLI injects its
default effort level. The fix is to use the **full model ID**
(`claude-haiku-4-5`) instead of the shorthand (`haiku`) — the
full ID bypasses the CLI's model-aliased defaults.

Only pass `--effort` for models that support extended thinking (Sonnet,
Opus). `generateText()` omits it by default and uses the full Haiku
model ID.

When using `--output-format text`, the entire response is plain text on
stdout — no JSON parsing needed. Use this for simple one-shot calls
(e.g. thread naming) where structured content blocks are unnecessary.

### `--output-format stream-json` is NDJSON

Each line is a JSON object with a `type` field: `"assistant"`, `"user"`,
or `"result"`. Parse line-by-line; buffer incomplete lines across chunks.

## Invocation patterns in Effie

### Streaming chat turn (`ClaudeCliService.stream()`)

Full-featured: NDJSON streaming, content block callbacks, session
resumption, system prompt injection. Used for the main chat loop.

```
claude --print --output-format stream-json --model <model>
       --permission-mode <mode> --append-system-prompt "<prompt>"
       [--resume <sessionId>] "<user message>"
```

Current defaults (`claude-cli.service.ts`):
- `DEFAULT_MODEL = "opus[1m]"`
- `DEFAULT_PERMISSION_MODE = "auto"`

### One-shot text generation (`ClaudeCliService.generateText()`)

Lightweight: plain text output, no session tracking. Used for background
tasks like thread naming where only the final text matters. `--effort`
is omitted by default (Haiku doesn't support it).

```
claude --print --output-format text --model claude-haiku-4-5 -- "<prompt>"
```

Has a **30-second timeout**: if the process hasn't exited by then,
SIGTERM is sent and the promise rejects. Error messages are truncated
to 500 chars.

### Health check (`SettingsRpc`)

Used for the welcome aside's health card (not chat):

```
claude --version          # 5s timeout via execFile
claude auth status        # 5s timeout, expects JSON on stdout
```

## Session resumption

Threads track a `sessionId` (nullable column on `ThreadEntity`). Flow:

1. First turn: no `--resume` flag. CLI's `result` event includes
   `session_id`.
2. Service persists `sessionId` on the thread row after turn completes.
3. Subsequent turns: `--resume <sessionId>` is appended to args.

This gives multi-turn memory without client-side message replay.
If a thread has no sessionId (e.g., first turn failed), the next turn
starts a fresh session.

## NDJSON streaming details

`child.stdout` emits arbitrary-sized chunks. The parser maintains a
line buffer:

```
buffer += chunk
lines = buffer.split("\n")
buffer = lines.pop()  // keep incomplete trailing line
for each complete line → processLine()
```

On `close`, any remaining buffer content is processed as a final line.

### Content block types extracted

| NDJSON event type | Blocks extracted |
|-------------------|-----------------|
| `"assistant"` | `text`, `tool_use` (from `message.content`) |
| `"user"` | `tool_result` (from `message.content`) |
| `"result"` | None (captures `session_id`, `duration_ms`, `total_cost_usd`) |

Malformed lines are logged as warnings and skipped.

### Error handling for streaming

- Non-zero exit: rejects with `RpcError(claudeCli, "claude exited
  <code>: <stderr tail>")`. Stderr truncated to 2000 chars.
- Spawn failure: rejects with `RpcError(claudeCli, "Failed to spawn
  claude: <message>")`.
- Missing result event on exit 0: rejects with `RpcError(claudeCli,
  "claude stream did not emit a result event.")`.

## Turn lifecycle and cancellation

`TurnRegistryService` tracks in-flight CLI processes in-memory
(`Map<threadId, RunningTurn>`). Cancellation sequence:

1. `cancel(threadId)` sends **SIGTERM** to the child process.
2. Sets a **2-second timeout**. If not exited → **SIGKILL**.
3. Removes turn from registry.
4. Push channel sends `turn.cancelled` to renderer.

On app quit (`before-quit`), `cancelAll()` sends SIGTERM to every
active turn with no timeout (OS reaps on process exit).

A guard prevents concurrent turns on the same thread — `message.send`
checks `turnRegistry.status(threadId)` and throws `TURN_IN_PROGRESS`
if one is already active.

## Thread naming side-call

On `workspace.thread.start`, a background `generateText()` call
(Haiku) generates a short title. The prompt includes workspace `cwd`
for project context. Flow:

1. Thread created with truncated prompt (first 127 chars) as name.
2. Background naming call fires (async, not awaited by main turn).
3. On success: thread name updated, `thread.renamed` push event sent.
4. On failure: silently kept the truncated name.

## Environment and PATH

### Environment variable overrides

Settings stores user-defined env vars (`settings.env`). Every CLI
spawn inherits: `{ ...process.env, ...settings.env }`. This lets
users set API keys, proxy configs, etc. without modifying shell
profiles.

### macOS PATH resolution at startup

Electron launched from Finder/Dock inherits a minimal PATH that
typically doesn't include `~/.local/bin` or `/opt/homebrew/bin`.
`main.ts` runs `fixPath()` synchronously at boot:

```
execFileSync(userShell, ["-ilc", 'echo -n "$PATH"'], { timeout: 2000 })
```

Validates output (must start with `/`, contain `:`), then overwrites
`process.env.PATH`. Falls back to Electron's default if validation
fails. This ensures `spawn("claude", ...)` resolves the binary.

## Summary of all spawn sites

| File | Method | Pattern | Format | Timeout |
|------|--------|---------|--------|---------|
| `claude-cli.service.ts` | `stream()` | Streaming | NDJSON | None |
| `claude-cli.service.ts` | `generateText()` | One-shot | text | 30s |
| `settings.rpc.ts` | `check()` | Health | text/JSON | 5s |
| `main.ts` | `fixPath()` | Bootstrap | N/A | 2s |
