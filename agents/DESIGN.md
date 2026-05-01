# Effie — Design

This document maps `IDEA.md` (the product concept) to the technical
decisions that drive implementation. `IDEA.md` is the _what_ and _why_;
`DESIGN.md` is the _how_. Whenever an idea is locked into a concrete
shape (component layout, data model, process model, etc.), it is
recorded here.

When this document and `IDEA.md` disagree, `IDEA.md` wins — fix this
document.

## Tech Stack

Already chosen and committed to (see `package.json`):

- _Shell_: Electron (Electron Forge + Vite plugin) for the desktop app.
- _Renderer_: React 19 + TypeScript.
- _Routing_: TanStack Router (in-renderer routing).
- _Data / async_: TanStack Query.
- _Styling_: TailwindCSS v4.
- _UI primitives_: shadcn/ui (Radix under the hood) + Lucide icons.
- _Fonts_: Inter (variable).
- _Main-process backend_: NestJS 11 (DI container, modules, lifecycle).
  We boot it via `NestFactory.createApplicationContext(AppModule)` from
  `src/main.ts` — i.e., a _non-HTTP_ Nest container running inside
  Electron's main process. There's no Express / Fastify adapter; Nest is
  used purely for its module / DI / event-emitter ergonomics.
- _Persistence layer_: TypeORM 0.3 + `better-sqlite3` (synchronous SQLite
  driver, native module). Wired through `@nestjs/typeorm`.
- _Config_: `@nestjs/config` (loaded globally; namespace `root`).
- _Eventing_: `@nestjs/event-emitter` (for in-process pub/sub between
  modules — chat → notifications, thread name updates, etc.).
- _Main-process TS transform_: `unplugin-swc` with legacy decorators +
  `decoratorMetadata` (Nest needs both). See `agents/GUIDE_packaging.md`
  for the Vite 8 / Oxc / SWC interaction we have to opt out of.

## App Layout

The whole app lives in a _single window_. The renderer composes a fixed
top-level layout (`src/renderer/components/layout/app-layout/`) made of
five regions:

```
┌─────────────────────────────────────────────────────────┐
│ AppHeader      Effie          [Welcome|Files|Git|Term]  │  h-8, draggable
├─────────────────────────────────────────────────────────┤
│            │                       │                    │
│ AppSidebar │     <main>            │     AppAside       │
│ ┌────────┐ │                       │                    │
│ │Workspc │ │  Chat (router         │  Welcome | Files | │
│ │  list  │ │  children)            │  Git | Terminal    │
│ ├────────┤ │                       │                    │
│ │Threads │ │                       │                    │
│ │  list  │ │                       │                    │
│ └────────┘ │                       │                    │
├─────────────────────────────────────────────────────────┤
│ AppFooter   cwd       [CLI status]      v0.0.1 / utils  │
└─────────────────────────────────────────────────────────┘
```

### Regions

- _AppHeader_ (`h-8`, full width)
  - macOS traffic-light room on the left (`pl-20`).
  - The titlebar is a drag region (`WebkitAppRegion: "drag"`).
  - Right side: tab control for the aside (see _Aside multiplexing_).
    The tab control is `no-drag` so clicks land.
- _AppSidebar_ (left column, `w-64`)
  - Top half (`flex-1/2`): _Workspaces_ list (Card).
  - Bottom half (`flex-1/2`): _Threads_ list (Card).
  - Each list row has a per-row dropdown menu (the
    `MoreHorizontalIcon` `CardAction`) for actions like
    rename / archive / delete / reorder / remap (see `IDEA.md`).
  - Lists, _not_ tabs (per `IDEA.md`).
- _`<main>`_ (center, `flex-1/3` of the area to the right of the sidebar)
  - Hosts the chat view via TanStack Router children.
  - Owns the composer, streamed messages, inline-collapsible tool
    calls, prompt queue, attach-file button, etc.
- _AppAside_ (right, `flex-2/3` of the area to the right of the sidebar)
  - Hosts whichever workspace tool is currently selected by the header
    tabs.
- _AppFooter_ (full width, bottom)
  - Left: current workspace `cwd`.
  - Center: global Claude CLI status (e.g. `Ready`).
  - Right: app version (links to GitHub) + utilities.

### Width Ratio

- Sidebar: fixed width (`w-64`).
- The remaining row is split between `<main>` and `AppAside` in a _1:2_
  ratio (`flex-1/3` vs. `flex-2/3`).
- _Locked._ Chat is intentionally the narrower region; the aside hosts
  file explorer / diff viewer / terminal which benefit from extra
  horizontal space, in line with Effie's "agent orchestrator + quick
  reference" positioning (see `IDEA.md` _Positioning_).
- Not user-resizable for now.

### Visibility

- _AppSidebar_, `<main>`, and _AppAside_ are _always visible_.
- No collapse / hide affordance for any of these regions.
- This keeps the layout predictable across workspace switches and
  removes a class of "where did my chat go" UX bugs.

### Aside Multiplexing

The aside is a single slot that displays exactly one of four views,
chosen by the header tab control:

| Tab        | Aside content                                                                              | State scope    |
| ---------- | ------------------------------------------------------------------------------------------ | -------------- |
| `welcome`  | Welcome / health-check screen (CLI detection, auth, env vars, user guide — see `IDEA.md`). | Global.        |
| `files`    | Code editor (file explorer + simple file editor).                                          | Per-workspace. |
| `git`      | Git diff + history viewer.                                                                 | Per-workspace. |
| `terminal` | Embedded terminal, running in the workspace `cwd`.                                         | Per-workspace. |

Rules:

- The header tab control is the _single source of truth_ for which view
  the aside currently shows.
- Selection is global to the app (one tab is "current" at any time
  across all workspaces). Switching workspaces does _not_ change the
  selected tab.
- The four views _coexist_ — they do not unmount each other. Switching
  tabs hides/shows; it does not destroy state. This is what lets the
  terminal session, editor buffers, and Git viewer keep their state
  while the user pokes around.
- `welcome` is global; the other three are workspace-scoped (see
  _Workspace-Scoped State_).

### Header Tabs as Aside Controller

`AppHeaderTabs` (`app-header-tabs.tsx`) is currently a placeholder
showing the four tabs (`welcome` / `files` / `git` / `terminal`) with no
controlled state. It documents the intended location for the aside
controller. Wiring is deferred to when the aside actually has content.

When wired:

- The active tab will live in a global app-level store (not
  per-workspace, since the selection is global per the rule above).
- The aside will render all four views and toggle visibility based on
  the active tab — _not_ unmount the inactive ones.

## Routing

URL state is the source of truth for "which workspace and thread is
active." The router is TanStack Router with `createHashHistory()` (so
the production build's `file://` URLs survive Electron's loader). Three
routes today:

```
/                                              landing — WelcomePage
                                               ("no workspace selected")
/workspaces/$workspaceId                       workspace selected; <main>
                                               renders WorkspacePage
                                               ("Pick a thread or create
                                               a new one")
/workspaces/$workspaceId/threads/$threadId     thread selected; <main>
                                               renders ThreadPage (a
                                               "Chat coming soon"
                                               placeholder; chat slice
                                               replaces this component)
```

Locked decisions:

- _Selection lives in the URL_, not in a client store. Refresh / back /
  forward / future deep-links all work for free; the active-row
  highlight in either sidebar list is just
  `useParams({ strict: false }).<paramName> === row.id`. No parallel
  zustand / context atom for "active workspace" — that would just have
  to stay in sync with the URL.
- _Hierarchy reflects the data hierarchy_ — the URL reads as a path
  through the model (`workspace → thread`), matching how Linear /
  Slack / Notion / Cursor do it.
- _Workspace `<Outlet />` is transparent_ — the workspace route's
  component is just `<Outlet />`, with a `workspaceIndexRoute` (`/`
  child) holding the empty-thread state. This is the canonical
  TanStack pattern for "show a default panel when no child is
  selected."
- _No auto-pick of most-recent thread on workspace click_ — the user
  lands on the workspace's empty-thread state. Rationale: avoids
  surprising re-routes on switch, keeps the empty state visible. Easy
  to flip later if it bites.
- _On thread create_, the renderer navigates to the new thread's URL
  so the row highlights and the route matches its place in the data
  model. On thread delete, if the deleted thread was the active route,
  the renderer falls back to `/workspaces/$workspaceId` rather than
  leaving a dead URL.

Restoring the last-active workspace across reboots is _not_ in scope
yet; if needed it lands as a one-line DB-backed setting (read at boot,
written by the layout's effect). Until then `/` is the cold-launch
landing.

## Workspace-Scoped State

A core requirement (`IDEA.md` _Workspace Tools / Workspace-Scoped
State_): switching workspaces must _not_ tear down workspace state or
running processes. Concretely:

- _Chat threads_: in-flight `claude --print` processes keep streaming
  in the background. Their output keeps accumulating into the thread's
  on-disk JSONL file regardless of which workspace is currently
  focused.
- _Editor_: open buffers and unsaved edits per workspace are preserved.
- _Terminal_: PTY processes per workspace stay alive; their scrollback
  is preserved.
- _Git viewer_: any cached diff/log state per workspace is preserved.

Implementation rule of thumb (TBD detail):

- Long-lived processes (claude streams, terminal PTYs) live in the main
  process, keyed by workspace id, and are independent of which
  workspace is currently focused in the renderer.
- Renderer-side per-workspace UI components mount once per workspace
  and are toggled hidden/shown rather than unmounted, so React state
  (scroll position, selection, etc.) survives workspace switches.
- This is a _placeholder_ for now — the layout exposes the slots; the
  process orchestration and renderer mount strategy will be detailed
  when those subsystems land.

## Backend (Main Process)

The Electron main process hosts a NestJS application context (see
_Tech Stack_). Everything backend — database access, IPC handlers,
process orchestration for `claude --print`, file watching, etc. — lives
inside Nest modules under `src/app/`.

### Module Layout

```
src/app/
  app.module.ts                       imports: [RpcModule, CoreModule,
                                                FilesystemModule, WorkspaceModule]
  rpc/                                RPC transport layer (peer of CoreModule;
                                      registered directly in AppModule because
                                      it is not "globally-used wiring" — it is
                                      the wiring for renderer ↔ main itself)
    rpc-handler.decorator.ts            @RpcHandler(method)
    rpc-dispatcher.ts                   Scans providers, binds ipcMain.handle
    rpc-error.ts                        RpcError class
    rpc.module.ts                       @Global() Nest module
  core/                               Globally-used wiring (config, db, events)
    core.module.ts                      imports: [...modules from core/modules]
    config/                             AppConfig + load function
    entities/                           TypeORM entities + barrel
    modules/                            Pre-configured global modules:
      config.module.ts                    ConfigModule.forRoot({ isGlobal, load })
      event-emitter.module.ts             EventEmitterModule.forRoot()
      typeorm.module.ts                   TypeOrmModule.forRootAsync + .forFeature
      index.ts                            [configModule, eventEmitterModule,
                                           typeormForRoot, typeormForFeature]
  filesystem/                         Filesystem capabilities (directory listing
                                      now; file read/watch later — used by the
                                      folder picker, file explorer, file
                                      editor, git viewer, etc.)
    filesystem.module.ts
    rpc/directory.rpc.ts                @RpcHandler("filesystem.directory.list")
  workspace/                          Feature module — workspace CRUD +
                                      thread CRUD (threads are an inner
                                      resource of the workspace bounded
                                      context, co-located rather than
                                      promoted to a sibling module).
    workspace.module.ts                 imports: [CoreModule, typeormForFeature]
    events.ts                           Cross-module workspace lifecycle
                                        events (typed const + payload).
    services/                           providers
      workspace.service.ts                CRUD + emits workspace.deleted
      thread.service.ts                   CRUD + @OnEvent listener
                                          (workspace.deleted → cascade)
    rpc/                                RPC controllers (transport-only)
      workspace.rpc.ts                    @RpcHandler("workspace.workspace.*")
      thread.rpc.ts                       @RpcHandler("workspace.thread.*")
```

Conventions:

- `CoreModule` aggregates globally-used wiring (config, db, events).
  Feature modules import `CoreModule` to get those.
- `RpcModule` is registered directly in `AppModule` (not via
  `core/modules/`). It owns the IPC dispatcher, which is transport, not
  cross-cutting wiring — keeping it out of `CoreModule` makes the
  separation between "domain wiring" and "transport binding" explicit.
- Per-feature _repositories_ are registered via `TypeOrmModule.forFeature`
  re-exported from `core/modules/typeorm.module.ts`. Currently
  `forFeature(entities)` is global to keep things simple while there's
  one feature module; we'll split per-feature `forFeature` lists when
  more feature modules land (the canonical NestJS pattern).
- `services/` folders use a `services/index.ts` barrel exporting a
  `services` array. `rpc/` folders mirror the same convention (`rpcs`
  array). Module `providers` lists are sorted alphabetically (`rpcs`
  before `services`).
- _RPC controllers ≠ services._ `*.rpc.ts` providers are transport-only
  thin classes that delegate to services. Services stay free of
  Electron / IPC concerns and can be unit-tested without booting Nest's
  IPC layer.
- _Service / RPC dependency naming_: deps are named after the type
  (`workspaceService`, `workspaceRepository`), not generically
  (`service`, `repository`). Once a class has more than one collaborator
  the generic name stops scaling, so we adopt the typed name from day
  one.

#### RPC method naming

Three segments: `<module>.<object>.<action>`.

- _module_ — bounded context (`workspace`, `filesystem`, ...).
- _object_ — resource type within the module (`workspace`, `directory`,
  `file`, ...). For modules that own one canonical resource the module
  and object names are the same (`workspace.workspace.create`); the
  redundancy is intentional — once `thread`, `attachment`, etc. land,
  the module shape stays uniform (`workspace.thread.create`).
- _action_ — verb (`create`, `list`, `delete`, `read`, ...).

Currently registered:

- `workspace.workspace.create | list | delete`
- `workspace.thread.create | list | rename | delete`
- `filesystem.directory.list`

### IPC

The renderer talks to the Nest container in the main process through a
single typed RPC layer. Wire shape:

```
renderer:
  rpc("workspace.workspace.create", { name, cwd })
    → window.api.invoke("workspace.workspace.create", payload)
       (preload contextBridge — only function the renderer ever calls)
       → ipcRenderer.invoke("rpc", { method, payload })

main:
  ipcMain.handle("rpc", ...)             ← RpcDispatcher (Nest provider)
    → discover @RpcHandler-decorated methods on all providers
    → zod-parse request, call handler, zod-parse response
    → return { ok: true, data } | { ok: false, code, message }

renderer:
  rpc() unwraps the envelope; throws RpcError({ code, message }) on { ok: false }
```

Locked decisions:

- _Single channel_ (`"rpc"`) for all methods. The preload script never
  grows per feature — `window.api.invoke(method, payload)` is the only
  surface exposed to the renderer. System state the renderer might
  otherwise need synchronously (e.g., the user's home directory) is
  served through RPC instead of being mirrored across the
  `contextBridge`. Concretely, `filesystem.directory.list` accepts an
  optional `path` and defaults to `homedir()` on the backend; the
  response always carries the resolved `path`, so the renderer learns
  where it is from the first call rather than knowing up front. Keeping
  the preload at one entry point (no `os` import, no `@/shared/rpc`
  alias in `vite.preload.config.ts`, no zod pulled into the preload
  bundle) is the rule; any future "renderer needs this synchronously"
  pressure should be answered with a backend default + response field,
  not a new `window.api.*` value.
- _Shared contract_: `src/shared/rpc.ts` defines a zod-schema-per-method
  map (`rpcContract`) and derives `RpcRequest<M>` / `RpcResponse<M>` /
  `RpcMethod` types. Both renderer and main import from this single
  file.
- _Controllers ≠ services_. RPC controllers (`*.rpc.ts`) carry the
  `@RpcHandler("namespace.method")` decorators and delegate to services.
  Services stay transport-free.
- _Error model_: backend throws `RpcError({ code, message })`; the
  dispatcher converts to a wire envelope (raw `Error` is not reliably
  structured-cloneable across IPC). The renderer's `rpc()` helper
  re-throws an `RpcError` with the same `code`. Call sites use idiomatic
  `try { await rpc(...) } catch (e) { ... }`.
- _Discovery is reflection-based._ `RpcDispatcher` uses Nest's
  `DiscoveryService` + `MetadataScanner` to walk all providers at
  `OnApplicationBootstrap`, find methods tagged with the
  `RPC_HANDLER_METADATA` symbol, and bind them. Adding a new RPC method
  is: extend `rpcContract`, add a `@RpcHandler(...)` method on a
  controller-style provider, register the provider in its module — no
  manual wiring at the dispatcher.
- _contextBridge security_: `contextIsolation: true`,
  `nodeIntegration: false`. The preload script is the _only_ surface
  exposed to the renderer; everything else (`fs`, `path`, Node) stays
  on the main side.

### Configuration

`@nestjs/config` is loaded globally with `load: [config]` from
`core/config/config.ts`. The factory returns
`{ root: { data: { dir } } }`. Two rules:

- _Single namespace_: everything Effie-owned lives under the `root`
  config key. Services read it via
  `configService.get<AppConfig>("root")!`.
- _Test override_: `process.env.DATA_DIR` overrides the default
  `~/.effie` path. Tests / dev scripts can set it to a temp dir to run
  in isolation without touching the user's real data.

The config factory ensures the data dir exists (`mkdirSync(dir,
{ recursive: true })`) so downstream services can assume it.

### Persistence

Hybrid model (see also `IDEA.md` _Persistence_):

- _SQLite_ (`~/.effie/database.sqlite`, via `better-sqlite3`) for
  _relational metadata_: workspaces, threads, settings overrides,
  archive flags, sort order, etc. ACID, queryable, evolves with
  TypeORM migrations.
- _JSONL files_ (`~/.effie/threads/<thread-id>.jsonl`, TBD path) for
  _thread message logs_. Append-friendly; survives crashes; trivially
  human-readable.
- _Folders_ (`~/.effie/attachments/<thread-id>/…`, TBD path) for
  _attachments_ (user-picked files, pasted screenshots).

The `database.sqlite` path is `join(config.data.dir, "database.sqlite")`
— inside `DATA_DIR` so test-isolation works.

Why hybrid (not pure files, not pure SQLite):

- Pure files: every "list workspaces" requires a directory walk + N
  small reads, every order/archive change is a file rewrite.
  Cross-table operations (e.g., delete-cascade, "last accessed thread
  per workspace") become awkward.
- Pure SQLite: thread message logs are append-only, large, and
  human-inspectable in development — JSONL fits that better than
  blob columns. Attachments shouldn't be in the DB anyway.
- The hybrid lets each piece live in the storage that matches its
  shape, without losing the relational integrity of metadata.

### Entities (current, will grow)

Two entities today: `WorkspaceEntity` and `ThreadEntity`, both under
`src/app/core/entities/`.

```ts
@Entity({ name: "workspaces" })
export class WorkspaceEntity {
  @PrimaryColumn() id!: string; // app-generated UUID v4
  @Column() @Index() name!: string;
  @Column() @Index() cwd!: string; // intentionally non-unique (N:1)
}

@Entity({ name: "threads" })
export class ThreadEntity {
  @PrimaryColumn() id!: string; // app-generated UUID v4
  @Column() @Index() workspaceId!: string; // plain column, no relation
  @Column() name!: string; // "Untitled" until first prompt
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
  @Column() @Index() lastActivityAt!: Date; // service-set at create
}
```

Decisions baked into this:

- _App-generated id_, not autoincrement — opaque, stable across folder
  remaps, no sequence-leak. Generated in service code with
  `crypto.randomUUID()` before insert.
- _Non-unique `cwd`_ on `WorkspaceEntity` — explicitly N:1 (many
  workspaces → same folder) per `IDEA.md` _Core Model_. Indexed for
  "list workspaces by folder" queries.
- _Plain `workspaceId` column on `ThreadEntity`, no `@ManyToOne`
  relation_ — the cascade on workspace delete is owned by the service
  layer (event-driven; see _Cross-module events_ below) rather than the
  DB. Keeping it a plain column avoids tangling row cleanup with the
  file cleanup that lands later (JSONL, attachments, claude-session
  pointer).
- _`lastActivityAt`_ drives the threads list's recency sort
  (`ORDER BY lastActivityAt DESC, id ASC`). Set to `now` at create-time
  in the service; the chat layer will bump it on every new message so
  active threads pop to the top of the sidebar.
- _`createdAt` / `updatedAt`_ via `@CreateDateColumn` /
  `@UpdateDateColumn` — auto-populated, no service code. Available now
  for "modified ago" affordances when the chat lands.

Pending (TBD, will land as features need them):

- Per-workspace defaults columns on `WorkspaceEntity`: `defaultModel`,
  `defaultThinkingBudget`, `defaultPermissionMode`,
  `appendedSystemPrompt`.
- Per-thread override columns on `ThreadEntity` (same four fields, all
  nullable = inherit from workspace).
- `archived: boolean` and `position: number` (or fractional
  `displayOrder`) on both entities for sidebar ordering / archive
  sections.
- `createdAt` / `updatedAt` on `WorkspaceEntity` (parity with
  `ThreadEntity`).
- `claudeSessionId: string | null` and `jsonlPath: string` on
  `ThreadEntity` once chat lands.
- A `SettingsEntity` (or a key/value table) for global settings (CLI
  path, env vars, theme).

### Cross-module events

`@nestjs/event-emitter` is the published cross-module pub/sub lane. The
first contract:

- _Source_: `src/app/workspace/events.ts` exports
  `WorkspaceEvents = { deleted: "workspace.deleted" } as const` and
  `interface WorkspaceDeletedPayload { id: string }`. Magic-string
  emitters are not allowed; use the typed const.
- _Emitter_: `WorkspaceService.delete(id)` emits the event _before_ it
  deletes the workspace row, via `eventEmitter.emitAsync(...)`. Order
  matters: a listener failure rejects `emitAsync` and the workspace
  row stays put — instead of being deleted with orphaned thread rows
  pointing at it.
- _Listener_: `ThreadService.@OnEvent(WorkspaceEvents.deleted)` runs
  `threadRepository.delete({ workspaceId })`. Future cleanup hooks
  (JSONL writer, attachment dirs, claude-session pointer) attach to
  the same event from wherever they end up living, without re-touching
  workspace code.

Even though emitter and listener are co-located today (both inside
`WorkspaceModule`), the event lane is the right shape for what the
codebase wants to be six months from now — when JSONL files and
attachments live in their own modules and need to hook the same
deletion.

### Schema evolution: `synchronize: true` is intentional

`TypeOrmModule.forRootAsync({ ..., synchronize: true })` is what we have
today, and it stays — _including in production builds_. TypeORM's
`synchronize` mode auto-applies entity changes to the live DB at boot,
which can silently drop columns / tables / rows whenever entity
definitions and the on-disk schema disagree.

This is a _deliberate_ trade-off, not an oversight. Per `IDEA.md`
_Positioning_, Effie is a personal-tool-first product: the cost of
"occasionally my local data gets wiped on a schema change" is
acceptable for the maintainer, and any other user adopting Effie
inherits the same trade-off knowingly. The benefit is zero migration
ceremony — schema iteration stays as fast as renaming an entity field.

Implications for anyone reading this later:

- _Don't "fix" this by adding migrations._ It's a feature of the
  product's stability bar, not a bug.
- _Don't add data the user can't afford to lose._ Anything that
  matters more than "convenience" (paid receipts, audit trails,
  irreplaceable user content) doesn't belong in this database.
- _On schema changes that would cause data loss, just accept it._
  Test the change in dev, ship it, the next boot rebuilds the schema,
  the user re-creates whatever they had. That's the contract.

If we ever genuinely need durable data across schema changes — e.g., a
future feature stores something expensive to recreate and we want to
support upgrades without wiping it — at that point we revisit, generate
an initial migration, switch to `synchronize: false` + `migrationsRun:
true`, and ship migrations going forward. Until then: not a goal.

## Storage Layout

(From `IDEA.md` _Persistence_ / _Storage_; restated here as the design
of record. See _Backend / Persistence_ above for the rationale.)

```
~/.effie/                              (overridable via DATA_DIR env var)
  database.sqlite                      SQLite — workspace + thread metadata
  threads/<thread-id>.jsonl            (TBD path) JSONL message logs
  attachments/<thread-id>/...          (TBD path) per-thread attachment dirs
```

- The data dir is auto-created at boot by `core/config/config.ts`.
- Effie _never_ writes inside the user's working directory.
- Claude Code's own session data stays where Claude Code puts it
  (`~/.claude/projects/<hash>/…`). Effie's `threads` row keeps a pointer
  (session id); it does not own or duplicate Claude's session files.

## Sidebar Lists

The two lists in `AppSidebar` (workspaces on top, threads on bottom)
share the same UX shape; the differences below are only where the
product semantics diverge.

### Shared conventions

- _Per-row actions_ live exclusively in a right-click `ContextMenu` on
  the row. No hover-revealed kebab; no card-level overflow menu. The
  earlier kebab placeholder was retired once the threads card shipped —
  one pattern across both lists.
- _Active-row visual_: the row's `Item` is rendered with
  `variant="outline"` when the URL points at it, `"default"`
  otherwise. Membership is derived from `useParams({ strict: false })`
  — no separate "active" state. The outline (over the more typical
  muted-fill treatment) is intentional: on low-quality monitors the
  `bg-muted/50` fill is hard to distinguish from the default row
  background, while a border survives.
- _No optimistic updates_, no loading skeletons (per `CLAUDE.md` —
  in-process SQLite is fast enough that any pre-data render is just a
  single-frame flash with no signal).
- _Cache invalidation, not patching_: mutations `invalidateQueries` and
  let TanStack Query refetch.

### Workspace Sidebar

Top half. Sorted alphabetically by name (`ORDER BY name ASC, id ASC`).
Empty state: "No workspaces yet. Click + to create one."

- _Add_ — `+` button in the card header opens the _Add Workspace_
  dialog (one direct click; no menu wrapping it).
- _Delete_ — right-click → _Delete_ → `AlertDialog` confirm.
- _No archive_ this iteration (deferred until the sidebar gains two
  list sections).
- _Active state_ — derived from the `/workspaces/$workspaceId` route
  param. Each row is a TanStack Router `<Link>`.
- TanStack Query key: `["workspaces"]`. Mutations:
  `workspace.workspace.{create,delete}` invalidate it on success.

### Thread Sidebar

Bottom half. Workspace-scoped (queries are keyed
`["threads", workspaceId]`). Sorted by recency:
`ORDER BY lastActivityAt DESC, id ASC`.

- _Add_ — `+` button in the card header runs the create mutation
  directly. _No dialog._ The new thread is created with the placeholder
  name `"Untitled"` (assigned by the backend), and the renderer
  navigates to `/workspaces/$workspaceId/threads/$threadId` so the row
  is selected and visible. The button is `disabled` when no workspace
  is selected.
- _Rename_ — right-click → _Rename_ → `Dialog` with a single name
  field, pre-filled with the current name, validated as non-empty +
  max 127 chars.
- _Delete_ — right-click → _Delete_ → `AlertDialog` confirm. If the
  deleted thread was the active route, the renderer navigates back to
  `/workspaces/$workspaceId` so we don't leave a dead URL.
- _Active state_ — derived from the `threadId` route param.
- _Empty states_:
  - No workspace selected: "Select a workspace to view threads."
  - Workspace selected, no threads: "No threads yet. Click + to create
    one."
- TanStack Query key: `["threads", workspaceId]`. Mutations:
  `workspace.thread.{create,rename,delete}` invalidate it on success.

### Add-Workspace Dialog: name auto-fill

The dialog has two fields, _Folder_ (folder picker) and _Name_ (text
input). The name is auto-derived in the renderer, not the backend:

- Component tracks a `nameTouched` boolean. It starts `false`.
- Whenever the folder changes (any picker navigation step) and
  `nameTouched` is still `false`, the name field is set to
  `basename(cwd)` automatically.
- The first manual edit to the name field flips `nameTouched` to
  `true`. After that, the name is owned by the user and the auto-fill
  no longer overwrites it.
- On dialog reopen, all state (including `nameTouched`) resets.

The backend's `workspace.workspace.create` schema therefore takes `name`
as _required_ (not optional). The service still trims, caps at 127 chars,
and rejects empty names — defense in depth — but the contract reflects
"the renderer always sends a name."

### Add-Workspace Dialog: folder picker

IDEA.md describes the dialog's left half as "folder selector
(file-explorer style)." We build a _custom_ in-app picker, deliberately
_not_ `dialog.showOpenDialog` (Electron's native picker), so it can be
driven by Playwright / WebdriverIO in tests — native OS dialogs can't.

Picker model: _single-level_ navigation, finder-style. The picker
renders the contents of one folder at a time. The folder currently on
screen _is_ the selection — there's no separate "click to select" vs
"double-click to enter" gesture. Clicking a subfolder navigates into
it (and selects it). A `..` row at the top of the list goes up one
level, and the header is a clickable breadcrumb of the current path
for fast deep-jumps.

Why single-level rather than the recursive expand/collapse tree it
used to be: the picker's job is "pick a folder," and a multi-level
tree complicates that with two competing affordances (expand vs
select). The single-level model removes the ambiguity (cwd ==
selection) and keeps the dialog simple. The eventual workspace _files_
aside will get its own multi-level `<FileTree>` molecule when that
feature lands; the two share the `filesystem.directory.list` RPC and
`DirectoryEntry` type, not UI code.

Layout: header (breadcrumb + show-hidden eye toggle) on top, scrollable
folder list below. No standalone path Input — the breadcrumb is the
source of truth for the current path. A "Go to path…" popover for
free-text entry is deferred; not blocking for first use.

### `<FolderPicker>` molecule

`src/renderer/components/molecules/folder-picker/` — single-level
folder navigator used by the Add-Workspace dialog.

Props:

- `value: string` — the current folder (also the selection). Empty
  string means "not yet bootstrapped" — the picker calls
  `filesystem.directory.list` with no `path` argument, the backend
  defaults to `homedir()`, and the picker calls `onChange` once with
  the resolved path so the parent adopts it. This avoids needing the
  renderer to know `homedir()` synchronously.
- `onChange(path)` — called on every navigation step, including the
  bootstrap callback above. Every step (clicking a subfolder,
  clicking `..`, clicking a breadcrumb segment) is treated as a
  selection — there is no separate commit gesture.

Behavior:

- _One query per folder_, key `["filesystem.directory.list", value]`,
  via TanStack Query. Bootstrap (`value === ""`) fires with
  `path: undefined` under cache key
  `["filesystem.directory.list", null]`; the query function pre-seeds
  the cache under the resolved-path key so the re-render after
  `onChange` hits cache.
- _Header_: clickable breadcrumb of the current path (each segment is
  a button → navigate to that ancestor); show-hidden eye toggle on the
  right (local component state, no persistence).
- _List_: `..` row first (omitted at `/`), then folder rows
  alphabetically. No row-level selection highlight — selection is
  implied by the header.
- _Hidden entries_ (dotfiles): hidden by default; the eye toggle
  reveals them.
- _Files_: not rendered. The picker is folder-only by definition;
  there is no `showFiles` knob.
- _Symlinks_ pointing at directories are navigable (`statSync` follow
  on the main side, same as before).
- _Posix-only_ path math (split by `/`, leading `/` is the root). Effie
  is macOS-first per `IDEA.md`; Windows path separators (`\`) aren't
  handled.

## Out-of-Layout Concerns

These are mentioned in `IDEA.md` but are _not_ slots in the layout —
they are overlays, modals, OS integrations, or styles:

- _`Cmd+K` command palette_: global keyboard-triggered overlay.
- _Add-workspace dialog_: modal, two-pane (folder picker + config).
- _Theme_: light / dark / system, applied via CSS (shadcn convention).
- _Native OS notifications_: fired from main process when a thread
  finishes and the app is not focused.

These will be designed in their own sections as they are built.

## Status

This document captures the decisions made so far around the app shell.
Subsequent sections (data model, IPC contracts, process orchestration,
chat rendering, editor / git / terminal internals, etc.) will be added
as those areas are designed.
