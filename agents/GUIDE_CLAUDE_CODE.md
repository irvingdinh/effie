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

### One-shot text generation (`ClaudeCliService.generateText()`)

Lightweight: plain text output, no session tracking. Used for background
tasks like thread naming where only the final text matters. `--effort`
is omitted by default (Haiku doesn't support it).

```
claude --print --output-format text --model claude-haiku-4-5 -- "<prompt>"
```
