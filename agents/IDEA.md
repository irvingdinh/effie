# Effie — Ideas

## Concept

Effie is a desktop GUI wrapper around Claude Code (`claude --print …`) for
developers who want to use Claude Code without working in a terminal, and
who want to work across *multiple projects* in a single app — switching
between projects as easily as switching between *workspaces*, instead of
juggling multiple editor windows (VSCode, JetBrains).

To support that, a workspace is more than just a chat: it also bundles a
lightweight set of developer tools (editor, Git viewer, terminal) scoped
to the workspace's `cwd`. See *Workspace Tools*.

*Platform*: macOS-first. Windows support is a nice-to-have for later.

## Positioning

Effie is *not* a replacement for a real code editor / IDE (VSCode,
JetBrains, etc.). For serious coding work, the user is expected to keep
using their real IDE.

Effie's focus is narrower:

- *Agent orchestration* — driving Claude Code across multiple projects
  from a single hub.
- *Quick reference* — peeking at files, scanning diffs, glancing at
  history, running quick commands, all without leaving the chat.

The bundled developer tools (editor, Git viewer, terminal) are
deliberately *lightweight* and exist only to serve those two use cases.
If a task warrants the full IDE, opening the real IDE is the right move
— Effie is not trying to win that fight.

## Core Model

- *Workspace*
  - Maps 1:1 to a folder on disk (the `cwd` for Claude Code invocations).
  - Represents a working project.
  - Contains multiple *threads*.
- *Thread*
  - A conversation with Claude Code, scoped to its workspace's `cwd`.
  - Multiple threads can exist per workspace (parallel conversations / tasks).
  - 1:1 with a Claude Code session, so it's *resumable* via `claude --resume`.

## Workspace Tools

Effie is designed as a *single hub* for working across multiple projects.
Every workspace bundles, alongside the chat with Claude Code, a
lightweight set of developer tools — all scoped to the workspace's `cwd`
so the user can review what Claude did, tweak files by hand, and run
commands without leaving Effie.

The baseline tool set is:

- *Code editor* — a lightweight, VSCode-style editor:
  - File explorer (tree view rooted at the workspace folder).
  - Simple file editor (open / edit / save text files).
  - Not a full IDE — no language servers, refactor tools, debugger, etc.
- *Git viewer* — a lightweight Git UI for the workspace folder:
  - *Diff viewer* (working-tree changes, staged vs. unstaged, per-file
    diffs).
  - *History viewer* (commit log + per-commit diff).
  - Read-only for now; staging / committing / branching is *not* in
    scope unless explicitly added later.
- *Terminal* — a simple embedded terminal simulator:
  - Runs in the workspace's `cwd`.
  - Inherits the same environment Effie uses to invoke `claude`.

### Workspace-Scoped State

- All workspace tools — chat threads, editor buffers, terminal sessions,
  Git viewer state — are *workspace-scoped*.
- Switching workspaces does *not* tear them down. State and any running
  processes (in-flight `claude` turns, live terminal sessions, etc.) are
  *kept alive in the background* so the user can flip between projects
  seamlessly and pick up exactly where they left off.

## Configuration

### Global Settings

- *Claude CLI path*
  - Auto-detect on launch (search `PATH`, common install locations).
  - If detection fails, the user can manually set the path to the `claude`
    binary on the welcome / health-check screen.
- *Environment variables*
  - User-defined env vars passed when invoking the `claude` CLI.
  - *Global only* — not configurable per workspace or per thread.
  - Edited from the welcome / health-check screen.

### Per-Workspace Settings

Defaults applied to new threads in this workspace:

- Default *model* (chosen from Effie's hard-coded model list — see *Models*).
- Default *thinking budget* (Claude's reasoning effort knob).
- Default *permission mode* — chosen from two Effie-controlled values
  (see *Permission Modes*).
- Custom *appended system prompt* (passed via `--append-system-prompt`;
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

- *auto* — allow most actions, trusting Claude's own decisions on what to
  run.
- *bypassPermissions* — allow everything, no gating.

Both modes are non-prompting, so the stream never blocks waiting for a
user approval. Claude Code's other (prompting / planning) modes are
*not* exposed.

## Effie's Mandatory System Prompt

Effie injects a mandatory system-prompt fragment into every thread (in
addition to the user's appended system prompt). It instructs Claude to:

- *Not* ask for permission to use tools.
- *Not* ask clarifying questions during a turn.
- *Not* enter plan mode.
- If unsure or wanting confirmation, just respond and wait for the user's
  next message.

This is how Effie sidesteps `claude --print`'s non-interactive nature:
rather than try to intercept tool-approval prompts mid-stream, Effie tells
Claude up front to never produce them. Combined with the non-prompting
permission modes Effie exposes (*auto* and *bypassPermissions*), tool
calls never gate the stream.

## Persistence

- Each thread is stored as a *file* on disk under Effie's app data
  (`~/.effie/…`). The thread file holds Effie-side metadata (name, archive
  state, per-thread overrides, attachment temp dir, link to the Claude
  session ID, etc.).
- The underlying Claude Code session lives where Claude Code normally puts
  it (`~/.claude/projects/<hash>/…`). Effie's thread file and Claude's
  session file are *separate* — Effie just keeps a pointer.
- Threads are resumable across app restarts via `claude --resume <session-id>`.
- *Thread file format*: JSONL (one JSON record per line; append-friendly).

## Storage

- All Effie state lives under `~/.effie/`:
  - Global settings.
  - Workspaces and their thread files.
  - Per-thread attachment temp folders.
- Effie *never* writes inside the user's working directory.

## UI / UX

- *Single window* for everything — no multi-window, no per-workspace window.
- Easy switching between workspaces and threads.
- *Lists* for workspaces and threads — no tabs.
- *Slash commands*: the user can type slash commands; Effie does *not*
  intercept them — they are passed through to `claude --print` and whatever
  Claude Code does with them is what happens. No picker UI.
- *Welcome / health-check screen* — rendered as an *aside* in the app
  layout (toggleable from anywhere, not a separate route or modal).
  Contains:
  - User guide.
  - Health check (claude CLI detected? auth state?).
  - Setup the path to the `claude` binary if auto-detect failed.
  - Global *environment variables* used when invoking the `claude` CLI.

## Runtime Behavior

- *Streaming output*: Claude's responses stream into the UI as they arrive.
- *Tool-use approvals*: handled by Effie's mandatory system prompt — Claude
  is told never to ask. No stream-interrupt-resume needed.
- *Attachments*:
  - Each thread has a dedicated *temp folder* (under Effie's app data).
  - Files / images the user attaches are written into that folder.
  - The mandatory system prompt instructs Claude to read attachments from
    this folder.
- *Prompt queueing*: the user can type and queue follow-up prompts while
  the previous turn is still streaming. Queued prompts are *visible* to
  the user, who can *discard* any of them (no edit / no reorder).
- *Stop / cancel*: supported, no confirmation dialog — just kill the
  underlying `claude` process. Any *queued* prompts are *kept* and *not*
  auto-sent — the user decides when (or whether) to send them.
- *Errors*: if `claude` exits non-zero or crashes mid-stream, surface the
  error *inline* in the thread (it's user error — show whatever the CLI
  reported). *Retry* simply re-sends the last user message.

## Claude Code Integration

- *MCP servers*: inherited from the workspace directory (no separate Effie
  config; Claude Code's normal project-scoped MCP discovery applies).
- *Sub-agents*: inherited from Claude Code (project + user level), not
  managed by Effie.
- *Hooks*: out of scope for Effie's UI.

## Workspace Lifecycle

- *Add workspace*: opens a dedicated dialog.
  - *Left half*: folder selector (file-explorer style).
  - *Right half*: further workspace config (model, thinking budget,
    permission mode, appended system prompt, etc.).
  - Entry points: *both* a button in the workspace list and a `Cmd+K`
    command-palette action.
- Workspaces can be *removed*, *archived*, and *reordered*. These actions
  live in a *dropdown menu* on each workspace row in the sidebar.
- *Missing folder*: if the workspace's mapped folder is moved or deleted,
  Effie does *not* special-case it — running `claude` will fail and the
  CLI's error is shown inline in the thread (treated as user error).
  The user can *remap* the folder from workspace settings.
- *Delete cascade*: deleting a workspace removes its entry under `~/.effie/`,
  cascade-deletes its thread files and per-thread attachment/upload temp
  dirs. The user's `cwd` (working folder) and Claude's own session files
  (`~/.claude/projects/<hash>/…`) are *left as-is*.

## Thread Lifecycle

- *Naming* (two-step):
  1. *Initial name*: the first prompt's content, truncated to 127
     characters. Set immediately so the thread always has a label.
  2. *Final name*: while the main agent is responding, Effie kicks off a
     separate one-shot `claude` call (Haiku, `low` thinking budget) to
     summarize the prompt into a short title, then replaces the initial
     name with the result. This naming side-call does *not* inherit the
     workspace's MCP servers, sub-agents, or `CLAUDE.md` context.
- Threads can be *renamed*, *deleted*, and *archived*. These actions live
  in a *dropdown menu* on each thread row in the sidebar.
- *No* message editing, *no* branching from a previous message.
- Entry points to create a new thread: *both* a button in the thread list
  and a `Cmd+K` command-palette action.
- *Delete cascade* (per-thread): same rules as workspace delete — removes
  the Effie thread file and its attachment temp dir; leaves the underlying
  Claude Code session on disk.

## Auth

- Effie does *not* manage auth. It depends entirely on the user's existing
  `claude` CLI authentication.

## Concurrency

- Multiple threads can run their `claude` process *simultaneously*
  (across or within a workspace). No cap.
- Within a single thread, follow-up prompts can be *queued* during a
  running turn.

## Rendering

- *Markdown* responses rendered (code blocks, syntax highlighting, etc.).
- *Tool calls / results* shown *inline* and *collapsible*.
- *Theme*: light + dark, defaulting to *system* (current behavior via
  shadcn).

## Inputs

- *Attach files*: via a *file picker* button in the composer (drag-and-drop
  is out of scope for now). Selected files are written to the thread's
  attachment temp folder.
- *Paste screenshots* directly from the clipboard into a thread (also
  written to the thread's attachment temp folder).

## Quality of Life

- Native OS notification when a thread finishes — *only* when the Effie
  app is *not* focused.
- *Command palette* (`Cmd+K`) for workspace + thread switching.

## Out of Scope (for now)

- Cost / token-usage display.
- Thread export / sharing.
- Editing / branching previous messages.
- Full-text search across thread contents.
- Toggling Claude Code's *plan mode* from the UI (and Effie actively
  instructs Claude *not* to enter plan mode).
- Auto-update for Effie itself.

