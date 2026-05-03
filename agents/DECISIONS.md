# Decisions

Append-only changelog of cross-cutting, negative-space, and historical
technical decisions. Newest first. Each entry is 2–4 lines: the
decision in the heading, the rationale below.

Entries are dated and never edited or deleted — a reversal is a new
entry with a later date. For the bar of what gets logged here vs. an
inline `// WHY:` comment vs. nowhere, see CLAUDE.md _Implementation
Rules_.

## 2026-05-03 — NestJS application context in Electron's main process

The main process boots a full NestJS `ApplicationContext` (not an HTTP
server). Services get proper DI, module boundaries, and lifecycle hooks
— and they unit-test without Electron. Alternatives: raw Node scripts
(no DI, sprawling globals) or Express (unused HTTP listener, port
binding for no local-only benefit).

## 2026-05-03 — No REST API; IPC-only communication

Despite using NestJS, Effie exposes zero HTTP endpoints. All
renderer↔main communication is Electron IPC (one RPC channel, one push
channel). REST would add an HTTP listener, port binding, and CORS for
a single-window desktop app that already has a faster in-process path.

## 2026-05-03 — Session resumption via `--resume`, not client-side replay

Threads store Claude's `session_id` and pass `--resume <id>` on the
next turn. Alternative was replaying all prior messages client-side,
but Claude Code owns its session files and resumption is cheaper than
reconstructing context. Trade-off: sessions are opaque — if Claude's
session files are deleted, the thread loses its memory.

## 2026-05-03 — macOS PATH resolution at boot via login shell

Electron launched from Finder/Dock inherits a minimal PATH (~3 entries).
`main.ts` runs `execFileSync(shell, ["-ilc", "echo -n $PATH"])` on
startup to capture the user's real PATH so `spawn("claude", ...)`
resolves. Blocking call (~200ms typical, 2s max timeout). Only runs on
macOS; Linux/Windows PATH is typically inherited correctly.

## 2026-05-03 — Turn cancellation: SIGTERM → 2s timeout → SIGKILL

Graceful first (SIGTERM lets Claude clean up temp files), then hard kill
after 2 seconds if still running. `cancelAll()` on app quit sends
SIGTERM only (no timeout — OS reaps children when parent exits). The
2s grace window balances responsiveness with cleanup.

## 2026-05-03 — Mandatory system prompt injected via `--append-system-prompt`

Every turn appends a Handlebars-rendered system prompt instructing
Claude to never ask for permission, never ask clarifying questions,
never enter plan mode, and stop if unsure. This is the mechanism that
makes `claude --print` (non-interactive) work without mid-stream
approval prompts. Coupled with `--permission-mode auto`.

## 2026-05-03 — Hardcoded model list; no dynamic discovery from CLI

IDEA.md specifies `haiku`, `sonnet[1m]`, `opus[1m]` as a static list.
Dynamic `claude models list` adds network latency at startup, version
skew risk, and UI complexity (unknown model capabilities). The list
changes infrequently enough to update manually.

## 2026-05-03 — No loading states for in-process reads (implementation rule enforcement)

Per CLAUDE.md: SQLite + main-process IPC completes in a single
microtask. Skeletons/spinners for workspace lists, thread metadata, or
directory browsing are a one-frame flash with no informational value.
Only genuinely slow operations (CLI streaming, network) get progress UI.
Zustand selectors and TanStack Query resolve synchronously after first
fetch.

## 2026-05-02 — Thread creation merged with first message; auto-naming uses workspace context

Threads no longer exist before the first prompt. `workspace.thread.start`
atomically creates the thread (named from first 127 chars of prompt),
persists the user message, and fires the main turn. A background Haiku
call refines the name using full workspace context (cwd). Reversal of the
original "no inherit" constraint — context-aware titles are worth the
extra latency since the call is fully background.

## 2026-05-02 — Settings stored in `~/.effie/settings.json`, separate from SQLite

Settings (claude CLI path override, env vars) must survive DB wipes
which IDEA.md explicitly allows on schema changes. A plain JSON file in
the same data dir is human-editable, trivially parseable, and decoupled
from TypeORM's `synchronize: true` lifecycle.

## 2026-05-02 — Aside tabs use Zustand state + CSS show/hide, not URL or unmount

IDEA.md requires tab content to survive switches (terminal sessions,
editor buffers). URL would couple aside state to routing (already
reserved for workspace/thread). Conditional mount/unmount would destroy
state. A Zustand atom with `display:none`/`display:contents` satisfies
both constraints with minimal code.

## 2026-05-02 — Settings forms use explicit save, not auto-save

A half-typed path (`/usr/lo`) or incomplete env key would break health
check or CLI invocation if persisted on every keystroke. Explicit save
gives the user control over when a potentially-breaking change takes
effect. Matches Postman/Docker Desktop pattern for configuration edits.

## 2026-05-02 — Chat is streaming; assistant content is structured ContentBlock[]

Reversal of 2026-05-01 single-shot decision. `claude --print
--output-format stream-json`, NDJSON parsed incrementally. Assistant
messages persisted as `JSON.stringify(ContentBlock[])` — text, tool_use,
and tool_result blocks pass-through from Claude's format. Renderer
parses on display; legacy plain-string content handled as `[{type:"text"}]`.

## 2026-05-02 — Push channel: single generic IPC channel; preload gains `on`/`off`

One `webContents.send("push", event)` channel for all main→renderer
push events. Consistent with "preload does not grow per feature" — one
`on` method serves all future push needs like `invoke` serves all RPCs.

## 2026-05-02 — TurnRegistry is in-memory; running turns do not survive app restart

A killed app means killed claude processes. On restart, the user's
last message is in JSONL with no response — they can re-send. No
persistent "in_progress" state to recover from.

## 2026-05-02 — Zustand store is transient; TanStack Query is source of truth for settled data

The turn store holds ephemeral in-flight streaming state (content
blocks, status). On turn completion, the store clears and TanStack
Query refetches from JSONL. No optimistic patching of the query cache.

## 2026-05-02 — `workspace.message.send` is non-blocking; results arrive via push

The RPC returns `{userMessage}` immediately after persisting the user
line. The turn runs in background; status transitions and content
blocks flow via the push channel. Decouples submission from completion
so navigation works during active turns.

## 2026-05-01 — Chat is single-shot, non-streaming; assistant content is plain markdown

`claude --print --output-format json`, parsed once at exit, full
response in one bubble. No `ai-elements`, no per-event tool-use parsing,
no streaming-events plumbing. Constrains `MessageService`, the
`workspace.message.*` contract, and the renderer; revisit when
responsiveness becomes a felt problem rather than a felt-prediction.

## 2026-05-01 — `synchronize: true` is intentional in production

Personal-tool stability bar (IDEA.md). Schema may wipe between
releases; no migrations. Don't add data the user can't afford to lose.
Revisit only if a feature stores something expensive to recreate.

## 2026-05-01 — URL is the source of truth for active workspace and thread

No client store, no parallel zustand / context atom. Refresh / back /
forward / future deep-links work for free. Active-row highlight is
`useParams({ strict: false }).<id> === row.id`.

## 2026-05-01 — Single RPC channel; preload does not grow per feature

`window.api.invoke(method, payload)` is the only surface exposed to the
renderer. Any "renderer needs this synchronously" pressure is answered
with a backend default + response field, not a new `window.api.*`
value.

## 2026-05-01 — RPC controllers are transport-only; services are transport-free

`*.rpc.ts` files own `@RpcHandler` decorators and delegate to services.
Services don't import Electron / IPC, so they unit-test without booting
the dispatcher.

## 2026-05-01 — RPC method naming: `<module>.<object>.<action>`

Three segments. Modules with one canonical resource repeat the name
(`workspace.workspace.create`); the redundancy is intentional so the
shape stays uniform once siblings (`workspace.thread.*`,
`workspace.attachment.*`) land.

## 2026-05-01 — Router uses `createHashHistory()`

Production builds load over `file://`, where browser-history paths
break Electron's loader. Hash history sidesteps it. Switching to
browser history would require shipping a custom Electron protocol.

## 2026-05-01 — Storage is hybrid: SQLite metadata + JSONL logs + blob attachments

Relational metadata in `database.sqlite` (workspaces, threads,
settings). Append-heavy thread message logs as one JSONL file per
thread. Attachments as per-thread folders. Each piece lives in the
storage shape that fits it.

## 2026-05-01 — Entity ids are app-generated UUID v4

Generated via `crypto.randomUUID()` in service code before insert. Not
autoincrement: opaque, stable across folder remaps, no sequence-leak.

## 2026-05-01 — `ThreadEntity.workspaceId` is a plain column; cascade is event-driven

No `@ManyToOne`, no DB-level `ON DELETE CASCADE`. `WorkspaceService`
emits `workspace.deleted` before the row delete; `ThreadService`
listens and cleans up. Lets future cleanup hooks (JSONL files,
attachment dirs, claude-session pointers) attach to the same event
without re-touching workspace code.

## 2026-05-01 — Cross-module events: typed const + emit-before-destructive-op

Event names live in `<module>/events.ts` as a typed const; magic-string
emitters are not allowed. Emit _before_ the destructive op via
`emitAsync` so a listener failure rejects the cascade with all rows
intact, instead of after with orphans.

## 2026-05-01 — `AppSidebar`, `<main>`, and `AppAside` are always visible

No collapse / hide affordance for any of the three regions. Removes a
class of "where did my chat go?" UX bugs and keeps the layout
predictable across workspace switches.

## 2026-05-01 — `<main>` : `AppAside` width ratio is 1:2, locked

Chat is intentionally the narrower region; the aside hosts file
explorer / diff viewer / terminal which benefit from horizontal space.
Matches Effie's agent-orchestrator + quick-reference positioning. Not
user-resizable.

## 2026-05-01 — No auto-pick of most-recent thread on workspace click

Clicking a workspace lands on its empty-thread state. Avoids surprising
re-routes on switch and keeps the empty state visible. Easy to flip
later if it bites.

## 2026-05-01 — Mutations invalidate queries; no optimistic patching

TanStack Query mutations call `invalidateQueries` on success and let
the cache refetch. In-process SQLite is fast enough that the refetch is
sub-frame; optimistic patching adds bug surface for no perceivable
win.

## 2026-05-01 — Folder picker is single-level, not a recursive tree

The picker's job is "pick a folder." A multi-level tree introduced two
competing affordances (expand vs. select). Single-level removes the
ambiguity (cwd == selection). The future workspace-files aside will
get its own multi-level `<FileTree>` molecule when that feature lands.

## 2026-05-01 — `CoreModule` = global wiring; `RpcModule` = transport

`CoreModule` aggregates config, db, events. `RpcModule` is registered
directly in `AppModule` rather than nested under `core/modules/`,
because IPC dispatch is transport, not cross-cutting wiring. Keeps the
"domain wiring vs. transport binding" split explicit.
