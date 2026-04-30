# CLAUDE.md

## Project Context

Before doing any work on this repo, read these two files in `agents/`
to load the project's product and technical context:

- `agents/IDEA.md` — the product concept (the *what* and *why* of
  Effie). Describes the workspace / thread model, configuration,
  workspace tools (lightweight editor / Git viewer / terminal),
  positioning, runtime behavior, lifecycle rules, etc.
- `agents/DESIGN.md` — the technical design (the *how*). Maps
  `IDEA.md` to concrete decisions: tech stack, app layout, region
  widths and visibility rules, aside multiplexing, workspace-scoped
  state model, storage layout, etc.

Rules of the road:

- When `DESIGN.md` and `IDEA.md` disagree, `IDEA.md` wins. Update
  `DESIGN.md` to match.
- When a new product idea is introduced, update `IDEA.md` first.
- When a new technical decision is made (or an existing one changes),
  update `DESIGN.md` so future sessions inherit it.
