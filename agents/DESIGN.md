# Effie — Design

This document maps `IDEA.md` (the product concept) to the technical
decisions that drive implementation. `IDEA.md` is the *what* and *why*;
`DESIGN.md` is the *how*. Whenever an idea is locked into a concrete
shape (component layout, data model, process model, etc.), it is
recorded here.

When this document and `IDEA.md` disagree, `IDEA.md` wins — fix this
document.

## Tech Stack

Already chosen and committed to (see `package.json`):

- *Shell*: Electron (Electron Forge + Vite plugin) for the desktop app.
- *Renderer*: React 19 + TypeScript.
- *Routing*: TanStack Router (in-renderer routing).
- *Data / async*: TanStack Query.
- *Styling*: TailwindCSS v4.
- *UI primitives*: shadcn/ui (Radix under the hood) + Lucide icons.
- *Fonts*: Inter (variable).

## App Layout

The whole app lives in a *single window*. The renderer composes a fixed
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

- *AppHeader* (`h-8`, full width)
  - macOS traffic-light room on the left (`pl-20`).
  - The titlebar is a drag region (`WebkitAppRegion: "drag"`).
  - Right side: tab control for the aside (see *Aside multiplexing*).
    The tab control is `no-drag` so clicks land.
- *AppSidebar* (left column, `min-w-64`)
  - Top half (`flex-1/2`): *Workspaces* list (Card).
  - Bottom half (`flex-1/2`): *Threads* list (Card).
  - Each list row has a per-row dropdown menu (the
    `MoreHorizontalIcon` `CardAction`) for actions like
    rename / archive / delete / reorder / remap (see `IDEA.md`).
  - Lists, *not* tabs (per `IDEA.md`).
- *`<main>`* (center, `flex-1/3` of the area to the right of the sidebar)
  - Hosts the chat view via TanStack Router children.
  - Owns the composer, streamed messages, inline-collapsible tool
    calls, prompt queue, attach-file button, etc.
- *AppAside* (right, `flex-2/3` of the area to the right of the sidebar)
  - Hosts whichever workspace tool is currently selected by the header
    tabs.
- *AppFooter* (full width, bottom)
  - Left: current workspace `cwd`.
  - Center: global Claude CLI status (e.g. `Ready`).
  - Right: app version (links to GitHub) + utilities.

### Width Ratio

- Sidebar: fixed minimum width (`min-w-64`).
- The remaining row is split between `<main>` and `AppAside` in a *1:2*
  ratio (`flex-1/3` vs. `flex-2/3`).
- *Locked.* Chat is intentionally the narrower region; the aside hosts
  file explorer / diff viewer / terminal which benefit from extra
  horizontal space, in line with Effie's "agent orchestrator + quick
  reference" positioning (see `IDEA.md` *Positioning*).
- Not user-resizable for now.

### Visibility

- *AppSidebar*, `<main>`, and *AppAside* are *always visible*.
- No collapse / hide affordance for any of these regions.
- This keeps the layout predictable across workspace switches and
  removes a class of "where did my chat go" UX bugs.

### Aside Multiplexing

The aside is a single slot that displays exactly one of four views,
chosen by the header tab control:

| Tab | Aside content | State scope |
|---|---|---|
| `welcome` | Welcome / health-check screen (CLI detection, auth, env vars, user guide — see `IDEA.md`). | Global. |
| `files` | Code editor (file explorer + simple file editor). | Per-workspace. |
| `git` | Git diff + history viewer. | Per-workspace. |
| `terminal` | Embedded terminal, running in the workspace `cwd`. | Per-workspace. |

Rules:

- The header tab control is the *single source of truth* for which view
  the aside currently shows.
- Selection is global to the app (one tab is "current" at any time
  across all workspaces). Switching workspaces does *not* change the
  selected tab.
- The four views *coexist* — they do not unmount each other. Switching
  tabs hides/shows; it does not destroy state. This is what lets the
  terminal session, editor buffers, and Git viewer keep their state
  while the user pokes around.
- `welcome` is global; the other three are workspace-scoped (see
  *Workspace-Scoped State*).

### Header Tabs as Aside Controller

`AppHeaderTabs` (`app-header-tabs.tsx`) is currently a placeholder
showing the four tabs (`welcome` / `files` / `git` / `terminal`) with no
controlled state. It documents the intended location for the aside
controller. Wiring is deferred to when the aside actually has content.

When wired:

- The active tab will live in a global app-level store (not
  per-workspace, since the selection is global per the rule above).
- The aside will render all four views and toggle visibility based on
  the active tab — *not* unmount the inactive ones.

## Workspace-Scoped State

A core requirement (`IDEA.md` *Workspace Tools / Workspace-Scoped
State*): switching workspaces must *not* tear down workspace state or
running processes. Concretely:

- *Chat threads*: in-flight `claude --print` processes keep streaming
  in the background. Their output keeps accumulating into the thread's
  on-disk JSONL file regardless of which workspace is currently
  focused.
- *Editor*: open buffers and unsaved edits per workspace are preserved.
- *Terminal*: PTY processes per workspace stay alive; their scrollback
  is preserved.
- *Git viewer*: any cached diff/log state per workspace is preserved.

Implementation rule of thumb (TBD detail):

- Long-lived processes (claude streams, terminal PTYs) live in the main
  process, keyed by workspace id, and are independent of which
  workspace is currently focused in the renderer.
- Renderer-side per-workspace UI components mount once per workspace
  and are toggled hidden/shown rather than unmounted, so React state
  (scroll position, selection, etc.) survives workspace switches.
- This is a *placeholder* for now — the layout exposes the slots; the
  process orchestration and renderer mount strategy will be detailed
  when those subsystems land.

## Storage Layout

(From `IDEA.md` *Persistence* / *Storage*; restated here as the design
of record.)

- Everything Effie owns lives under `~/.effie/`:
  - Global settings.
  - Per-workspace folders, each containing thread files (JSONL) and
    per-thread attachment temp dirs.
- Effie *never* writes inside the user's working directory.
- Claude Code's own session data stays where Claude Code puts it
  (`~/.claude/projects/<hash>/…`). Effie keeps a pointer (session id)
  in its thread file; it does not own or duplicate that data.

## Out-of-Layout Concerns

These are mentioned in `IDEA.md` but are *not* slots in the layout —
they are overlays, modals, OS integrations, or styles:

- *`Cmd+K` command palette*: global keyboard-triggered overlay.
- *Add-workspace dialog*: modal, two-pane (folder picker + config).
- *Theme*: light / dark / system, applied via CSS (shadcn convention).
- *Native OS notifications*: fired from main process when a thread
  finishes and the app is not focused.

These will be designed in their own sections as they are built.

## Status

This document captures the decisions made so far around the app shell.
Subsequent sections (data model, IPC contracts, process orchestration,
chat rendering, editor / git / terminal internals, etc.) will be added
as those areas are designed.
