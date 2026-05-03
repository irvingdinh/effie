# CLAUDE.md

## Project Context

Before doing any work on this repo, read these two files in `agents/`
to load the project's product and technical context:

- `agents/IDEA.md` — the product concept and mental model (the _what_
  and _why_ of Effie). Describes the workspace / thread model,
  configuration, workspace tools (lightweight editor / Git viewer /
  terminal), layout, positioning, runtime behavior, lifecycle rules,
  etc. Stable; edited only on product changes.
- `agents/DECISIONS.md` — append-only changelog of cross-cutting,
  negative-space, and historical technical decisions. Each entry is a
  short, dated rationale for a choice the code alone doesn't explain.
  Newest first.

## Repository Map

Top-level directories and their responsibilities. Granularity stops at
the directory level so the map survives refactors.

- `src/app/` — NestJS application context running in Electron's main
  process. Contains the RPC dispatcher, core wiring (config, db,
  events, push service), filesystem capabilities, workspace + thread
  feature module, and settings feature module.
- `src/renderer/` — React app loaded into the `BrowserWindow`. Pages
  (router targets), the layout shell, molecule components, shadcn UI
  primitives, hooks, and the renderer's RPC client.
- `src/shared/` — code shared between main and renderer (the RPC
  contract — zod schemas + derived types, and the push event contract
  — typed event discriminated union + content block types).
- `src/main.ts` / `src/preload.ts` — Electron entry points. `main.ts`
  boots the Nest container, creates the `BrowserWindow`, and resolves
  the shell PATH on macOS; `preload.ts` exposes `window.api.invoke`
  (RPC) and `window.api.on` (push events) over `contextBridge`.
- `agents/` — `IDEA.md` (vision), `DECISIONS.md` (decision log),
  `GUIDE_*.md` (operational lessons).

## Operational Guides

Topic-specific guides that capture lessons we've already learned —
read the matching one _first_ whenever the topic comes up, before
investigating from scratch:

- `agents/GUIDE_PACKAGING.md` — **production packaging** with
  `npm run make`. Covers the full failure catalog we've encountered
  (Oxc decorator helpers, `node_modules` stripping, empty-shell
  pruner interactions, peer-dep gaps, version-conflict nesting,
  cascading whack-a-mole), the bundling strategy that prevents
  recurrence, the diagnostic recipe for new errors, and a
  recreate-on-demand verification script. Whenever an
  `Cannot find module` (or similar packaging error) appears, start
  here.
- `agents/GUIDE_CLAUDE_CODE.md` — **Claude Code CLI integration**.
  Covers the flags Effie uses (`--effort` not `--thinking-budget`,
  output formats, permission modes), invocation patterns (streaming
  vs one-shot), and common mistakes. Read before adding new CLI
  spawn calls.

Rules of the road:

- When a new product idea is introduced, update `IDEA.md` first.
- When a new operational lesson is worth keeping (a bug class with a
  reusable fix, a multi-step diagnosis, a non-obvious configuration
  pattern), add or update an `agents/GUIDE_<topic>.md` and link it
  in the _Operational Guides_ section above.

## Implementation Rules

Code- and UX-level conventions that apply across the codebase:

- _No loading state for local work in the renderer._ Effie's
  backend is in-process (`better-sqlite3` + main-process IPC,
  single-microtask round-trip), so reads — workspace lists, thread
  metadata, directory listings, etc. — land effectively instantly.
  Skeletons / spinners there are just a one-frame flash with no
  signal; render `null` (or the resolved state) during the brief
  pre-data window instead. _The only_ loading / progress UI in the
  renderer is reserved for genuinely slow work: streaming responses
  from the Claude Code agent, long-running CLI invocations, network
  I/O. Those get explicit progress / streaming UI.

- _`// WHY:` comments for local rationale._ When a non-obvious local
  decision warrants explanation, leave a `// WHY:` comment on the line
  directly above the decision (or above the block). Keep it 1–4 lines;
  longer rationale belongs in `agents/DECISIONS.md`. Cross-reference
  the relevant section of `IDEA.md` or `DECISIONS.md` when the local
  choice is downstream of a higher-level decision. `// NOTE:`,
  `// TODO:`, and `// FIXME:` retain their conventional meanings;
  `// WHY:` is reserved for architectural rationale and stays
  greppable across the codebase as a class.

- _What goes in `agents/DECISIONS.md`._ Add an entry only when _both_
  are true: (a) the decision is cross-cutting — spans multiple files,
  governs a pattern, or is a thing-not-done — AND (b) future readers
  could not reconstruct the WHY from the code alone. Local-but-
  non-obvious decisions get a `// WHY:` comment instead. Decisions
  obvious from the code get neither. Entries are dated, newest first,
  2–4 lines each; never edited or deleted — a reversal is a new entry
  with a later date.
