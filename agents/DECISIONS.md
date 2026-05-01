# Decisions

Append-only changelog of cross-cutting, negative-space, and historical
technical decisions. Newest first. Each entry is 2–4 lines: the
decision in the heading, the rationale below.

Entries are dated and never edited or deleted — a reversal is a new
entry with a later date. For the bar of what gets logged here vs. an
inline `// WHY:` comment vs. nowhere, see CLAUDE.md _Implementation
Rules_.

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
