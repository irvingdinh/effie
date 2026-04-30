# CLAUDE.md

## Project Context

Before doing any work on this repo, read these two files in `agents/`
to load the project's product and technical context:

- `agents/IDEA.md` — the product concept (the _what_ and _why_ of
  Effie). Describes the workspace / thread model, configuration,
  workspace tools (lightweight editor / Git viewer / terminal),
  positioning, runtime behavior, lifecycle rules, etc.
- `agents/DESIGN.md` — the technical design (the _how_). Maps
  `IDEA.md` to concrete decisions: tech stack, app layout, region
  widths and visibility rules, aside multiplexing, workspace-scoped
  state model, storage layout, etc.

## Operational Guides

Topic-specific guides that capture lessons we've already learned —
read the matching one _first_ whenever the topic comes up, before
investigating from scratch:

- `agents/GUIDE_packaging.md` — **production packaging** with
  `npm run make`. Covers the full failure catalog we've encountered
  (Oxc decorator helpers, `node_modules` stripping, empty-shell
  pruner interactions, peer-dep gaps, version-conflict nesting,
  cascading whack-a-mole), the bundling strategy that prevents
  recurrence, the diagnostic recipe for new errors, and a
  recreate-on-demand verification script. Whenever an
  `Cannot find module` (or similar packaging error) appears, start
  here.

Rules of the road:

- When `DESIGN.md` and `IDEA.md` disagree, `IDEA.md` wins. Update
  `DESIGN.md` to match.
- When a new product idea is introduced, update `IDEA.md` first.
- When a new technical decision is made (or an existing one changes),
  update `DESIGN.md` so future sessions inherit it.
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
