# Effie — Ideas

## Concept

Effie is a desktop GUI wrapper around Claude Code (`claude --print …`) for
developers who want to use Claude Code without working in a terminal, and
who want to work across _multiple projects_ in a single app — switching
between projects as easily as switching between _workspaces_, instead of
juggling multiple editor windows (VSCode, JetBrains).

To support that, a workspace is more than just a chat: it also bundles a
lightweight set of developer tools (editor, Git viewer, terminal) scoped
to the workspace's `cwd`. See _Workspace Tools_.

_Platform_: macOS-first. Windows support is a nice-to-have for later.

## Positioning

Effie is _not_ a replacement for a real code editor / IDE (VSCode,
JetBrains, etc.). For serious coding work, the user is expected to keep
using their real IDE.

Effie's focus is narrower:

- _Agent orchestration_ — driving Claude Code across multiple projects
  from a single hub.
- _Quick reference_ — peeking at files, scanning diffs, glancing at
  history, running quick commands, all without leaving the chat.

The bundled developer tools (editor, Git viewer, terminal) are
deliberately _lightweight_ and exist only to serve those two use cases.
If a task warrants the full IDE, opening the real IDE is the right move
— Effie is not trying to win that fight.

_Personal-tool stability bar_: Effie is built and shipped primarily for
the maintainer's own use. One concrete consequence: the schema is
allowed to mutate freely between releases, which means Effie's local
state (workspaces, threads, settings) may be wiped on any update where
the schema changed. Other users adopting Effie inherit this trade-off
knowingly. Anything that needs durability across releases doesn't
belong in Effie.

## Core Model

- _Workspace_
  - Bound to a folder on disk (the `cwd` for Claude Code invocations).
  - The relationship is _N:1_, not 1:1: the user can create multiple
    workspaces pointing at the same folder for different purposes
    (e.g., one workspace for "frontend bug-fix" and another for
    "backend refactor" rooted at the same repo). Workspaces are
    distinguished by id + name, not by folder path.
  - Represents a working project.
  - Contains multiple _threads_.
- _Thread_
  - A conversation with Claude Code, scoped to its workspace's `cwd`.
  - Multiple threads can exist per workspace (parallel conversations / tasks).
  - 1:1 with a Claude Code session, so it's _resumable_ via `claude --resume`.

## Workspace Tools

Effie is designed as a _single hub_ for working across multiple projects.
Every workspace bundles, alongside the chat with Claude Code, a
lightweight set of developer tools — all scoped to the workspace's `cwd`
so the user can review what Claude did, tweak files by hand, and run
commands without leaving Effie.

The baseline tool set is:

- _Code editor_ — a lightweight, VSCode-style editor:
  - File explorer (tree view rooted at the workspace folder).
  - Simple file editor (open / edit / save text files).
  - Not a full IDE — no language servers, refactor tools, debugger, etc.
- _Git viewer_ — a lightweight Git UI for the workspace folder:
  - _Diff viewer_ (working-tree changes, staged vs. unstaged, per-file
    diffs).
  - _History viewer_ (commit log + per-commit diff).
  - Read-only for now; staging / committing / branching is _not_ in
    scope unless explicitly added later.
- _Terminal_ — a simple embedded terminal simulator:
  - Runs in the workspace's `cwd`.
  - Inherits the same environment Effie uses to invoke `claude`.

### Workspace-Scoped State

- All workspace tools — chat threads, editor buffers, terminal sessions,
  Git viewer state — are _workspace-scoped_.
- Switching workspaces does _not_ tear them down. State and any running
  processes (in-flight `claude` turns, live terminal sessions, etc.) are
  _kept alive in the background_ so the user can flip between projects
  seamlessly and pick up exactly where they left off.

## Configuration

### Global Settings

- _Claude CLI path_
  - Auto-detect on launch (search `PATH`, common install locations).
  - If detection fails, the user can manually set the path to the `claude`
    binary on the welcome / health-check screen.
- _Environment variables_
  - User-defined env vars passed when invoking the `claude` CLI.
  - _Global only_ — not configurable per workspace or per thread.
  - Edited from the welcome / health-check screen.

### Per-Workspace Settings

Defaults applied to new threads in this workspace:

- Default _model_ (chosen from Effie's hard-coded model list — see _Models_).
- Default _thinking budget_ (Claude's reasoning effort knob).
- Default _permission mode_ — chosen from two Effie-controlled values
  (see _Permission Modes_).
- Custom _appended system prompt_ (passed via `--append-system-prompt`;
  appended to Claude Code's base system prompt, never replacing it).

### Per-Thread Settings

- A thread starts with its workspace's defaults.
- Any of the workspace defaults (model, thinking budget, permission mode,
  appended system prompt) can be overridden on the thread at any time.

### Models

Hard-coded list of selectable models (no auto-discovery from the CLI):

- `haiku`
- `sonnet[1m]`
- `opus[1m]`

### Thinking Budget

Selectable presets:

- `low`
- `medium`
- `high`
- `xhigh`
- `max`

### Permission Modes

Effie controls the permission story end-to-end and exposes only two modes:

- _auto_ — allow most actions, trusting Claude's own decisions on what to
  run.
- _bypassPermissions_ — allow everything, no gating.

Both modes are non-prompting, so the stream never blocks waiting for a
user approval. Claude Code's other (prompting / planning) modes are
_not_ exposed.

## Effie's Mandatory System Prompt

Effie injects a mandatory system-prompt fragment into every thread (in
addition to the user's appended system prompt). It instructs Claude to:

- _Not_ ask for permission to use tools.
- _Not_ ask clarifying questions during a turn.
- _Not_ enter plan mode.
- If unsure or wanting confirmation, just respond and wait for the user's
  next message.

This is how Effie sidesteps `claude --print`'s non-interactive nature:
rather than try to intercept tool-approval prompts mid-stream, Effie tells
Claude up front to never produce them. Combined with the non-prompting
permission modes Effie exposes (_auto_ and _bypassPermissions_), tool
calls never gate the stream.

## Persistence

Effie splits state by _what kind_ of state it is:

- _Metadata is relational_ — workspaces, threads, per-workspace and
  per-thread settings overrides, archive flags, sort order, links to
  Claude Code session ids. Stored in a single embedded SQLite database
  (`~/.effie/database.sqlite`).
- _Thread message logs are append-heavy_ — kept as one JSONL file per
  thread (one JSON record per line), so streamed turns can be appended
  cheaply and resumed safely.
- _Attachments are blobs_ — each thread has a dedicated folder for
  user-attached files / pasted screenshots.

The underlying Claude Code session lives where Claude Code normally puts
it (`~/.claude/projects/<hash>/…`); Effie's metadata row keeps a pointer
to the session id, but Effie does not own or duplicate Claude's session
files. Threads are resumable across app restarts via
`claude --resume <session-id>`.

## Storage

- All Effie state lives under `~/.effie/`:
  - SQLite database (workspaces, threads, settings).
  - Per-thread JSONL message logs.
  - Per-thread attachment folders.
- Effie _never_ writes inside the user's working directory.

## UI / UX

- _Single window_ for everything — no multi-window, no per-workspace window.
- Easy switching between workspaces and threads.
- _Lists_ for workspaces and threads — no tabs.
- _Per-row actions_ on workspace and thread rows live in a right-click
  context menu, not a hover-revealed kebab.
- _Slash commands_: the user can type slash commands; Effie does _not_
  intercept them — they are passed through to `claude --print` and whatever
  Claude Code does with them is what happens. No picker UI.
- _Welcome / health-check screen_ — rendered as an _aside_ in the app
  layout (toggleable from anywhere, not a separate route or modal).
  Contains:
  - User guide.
  - Health check (claude CLI detected? auth state?).
  - Setup the path to the `claude` binary if auto-detect failed.
  - Global _environment variables_ used when invoking the `claude` CLI.

### Layout

The single window is divided into five regions:

- _Top_: a header with the app name and a tab control for the
  right-hand panel.
- _Left column_: the workspace list (top half) and the thread list
  (bottom half).
- _Center_: the chat with the currently-selected thread, including
  the composer, streamed messages, and prompt queue.
- _Right panel_: one of four workspace tools (Welcome, Files, Git,
  Terminal), selected by the header tab control.
- _Bottom_: a footer with the current workspace's `cwd` and global
  app status.

The header's tab control is the single source of truth for which
workspace tool is showing. Switching tabs hides/shows the views; it
does _not_ unmount or recreate them — terminal sessions, editor
buffers, and Git viewer state survive tab switches and workspace
switches alike. The Welcome tab is global; the other three are
workspace-scoped.

## Runtime Behavior

- _Streaming output_: Claude's responses stream into the UI as they arrive.
- _Tool-use approvals_: handled by Effie's mandatory system prompt — Claude
  is told never to ask. No stream-interrupt-resume needed.
- _Attachments_:
  - Each thread has a dedicated _temp folder_ (under Effie's app data).
  - Files / images the user attaches are written into that folder.
  - The mandatory system prompt instructs Claude to read attachments from
    this folder.
- _Prompt queueing_: the user can type and queue follow-up prompts while
  the previous turn is still streaming. Queued prompts are _visible_ to
  the user, who can _discard_ any of them (no edit / no reorder).
- _Stop / cancel_: supported, no confirmation dialog — just kill the
  underlying `claude` process. Any _queued_ prompts are _kept_ and _not_
  auto-sent — the user decides when (or whether) to send them.
- _Errors_: if `claude` exits non-zero or crashes mid-stream, surface the
  error _inline_ in the thread (it's user error — show whatever the CLI
  reported). _Retry_ simply re-sends the last user message.

## Claude Code Integration

- _MCP servers_: inherited from the workspace directory (no separate Effie
  config; Claude Code's normal project-scoped MCP discovery applies).
- _Sub-agents_: inherited from Claude Code (project + user level), not
  managed by Effie.
- _Hooks_: out of scope for Effie's UI.

## Workspace Lifecycle

- _Add workspace_: opens a dedicated dialog.
  - _Left half_: folder selector (file-explorer style).
  - _Right half_: further workspace config (model, thinking budget,
    permission mode, appended system prompt, etc.).
  - Entry points: _both_ a button in the workspace list and a `Cmd+K`
    command-palette action.
- Workspaces can be _removed_, _archived_, and _reordered_. These actions
  live in a _dropdown menu_ on each workspace row in the sidebar.
- _Missing folder_: if the workspace's mapped folder is moved or deleted,
  Effie does _not_ special-case it — running `claude` will fail and the
  CLI's error is shown inline in the thread (treated as user error).
  The user can _remap_ the folder from workspace settings.
- _Delete cascade_: deleting a workspace removes its entry under `~/.effie/`,
  cascade-deletes its thread files and per-thread attachment/upload temp
  dirs. The user's `cwd` (working folder) and Claude's own session files
  (`~/.claude/projects/<hash>/…`) are _left as-is_.

## Thread Lifecycle

- _Naming_:
  - _Pre-prompt placeholder_: a thread that exists before any prompt has
    been sent is named `Untitled`, set by the backend at create-time so
    the row always has a label. The two-step flow below overwrites this
    placeholder the moment the user sends their first prompt.
  - _Two-step_ (kicks in on the first prompt):
    1. _Initial name_: the first prompt's content, truncated to 127
       characters. Set immediately so the thread always has a label.
    2. _Final name_: while the main agent is responding, Effie kicks off
       a separate one-shot `claude` call (Haiku, `low` thinking budget)
       to summarize the prompt into a short title, then replaces the
       initial name with the result. This naming side-call does _not_
       inherit the workspace's MCP servers, sub-agents, or `CLAUDE.md`
       context.
- Threads can be _renamed_, _deleted_, and _archived_. These actions live
  in a _dropdown menu_ on each thread row in the sidebar.
- _No_ message editing, _no_ branching from a previous message.
- Entry points to create a new thread: _both_ a button in the thread list
  and a `Cmd+K` command-palette action.
- _Delete cascade_ (per-thread): same rules as workspace delete — removes
  the Effie thread file and its attachment temp dir; leaves the underlying
  Claude Code session on disk.

## Auth

- Effie does _not_ manage auth. It depends entirely on the user's existing
  `claude` CLI authentication.

## Concurrency

- Multiple threads can run their `claude` process _simultaneously_
  (across or within a workspace). No cap.
- Within a single thread, follow-up prompts can be _queued_ during a
  running turn.

## Rendering

- _Markdown_ responses rendered (code blocks, syntax highlighting, etc.).
- _Tool calls / results_ shown _inline_ and _collapsible_.
- _Theme_: light + dark, defaulting to _system_ (current behavior via
  shadcn).

## Inputs

- _Attach files_: via a _file picker_ button in the composer (drag-and-drop
  is out of scope for now). Selected files are written to the thread's
  attachment temp folder.
- _Paste screenshots_ directly from the clipboard into a thread (also
  written to the thread's attachment temp folder).

## Quality of Life

- Native OS notification when a thread finishes — _only_ when the Effie
  app is _not_ focused.
- _Command palette_ (`Cmd+K`) for workspace + thread switching.

## Out of Scope (for now)

- Cost / token-usage display.
- Thread export / sharing.
- Editing / branching previous messages.
- Full-text search across thread contents.
- Toggling Claude Code's _plan mode_ from the UI (and Effie actively
  instructs Claude _not_ to enter plan mode).
- Auto-update for Effie itself.
