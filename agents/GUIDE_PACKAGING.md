# Guide — Production Packaging (`npm run make`)

This guide documents every distinct failure mode we hit while making the
Electron Forge + Vite 8 + NestJS + TypeORM stack produce a working
production build, what causes each one, how to fix it, and how to verify
the fix. Read this _before_ attempting to debug any new `npm run make`
failure — the chances are high that the symptom is one we've already
solved.

## Stack baseline

- _Shell_: Electron Forge 7 + `@electron-forge/plugin-vite@^7.11`.
- _Bundler_: Vite 8 (Rolldown/Oxc under the hood).
- _Main-process transform_: `unplugin-swc` (we drive decorators ourselves;
  see `src/main.ts` and `vite.main.config.ts`).
- _Backend_: NestJS 11, TypeORM 0.3, `better-sqlite3` (native module).
- _Native module unpacking_: `@electron-forge/plugin-auto-unpack-natives`.
- _Renderer_: React 19 + Tailwind CSS v4 via `@tailwindcss/vite` plugin
  (no postcss.config.js needed) + `@vitejs/plugin-react`.

## Development workflow

| Command | What it does |
|---------|-------------|
| `npm start` | `electron-forge start` — builds all three Vite targets (main, preload, renderer) in dev mode with HMR, launches Electron. |
| `npm run package` | Builds + packages into `out/` without creating distributables. Good for quick smoke tests. |
| `npm run make` | Full pipeline: build → package → create distributable artifacts (ZIP on macOS). |
| `npm run lint` | ESLint + Prettier check (no writes). |
| `npm run lint:fix` | ESLint + Prettier auto-fix. |

### Build output locations

| Target | Dev output | Production output |
|--------|-----------|------------------|
| Main process | `.vite/build/main.js` | Same (copied into asar) |
| Preload script | `.vite/build/preload.js` | Same (copied into asar) |
| Renderer | `.vite/renderer/main_window/` | Same (copied into asar) |
| Distributable | — | `out/make/zip/darwin-arm64/` |

### Vite configuration triad

- `vite.main.config.ts` — Main process: SWC for NestJS decorators,
  `oxc: false`, external native modules + optional peers, Rollup
  externalization rules.
- `vite.preload.config.ts` — Preload: minimal (empty config), no
  special processing needed.
- `vite.renderer.config.ts` — Renderer: `@vitejs/plugin-react` for
  JSX, `@tailwindcss/vite` for Tailwind v4, path alias `@` → `./src`.

### TypeScript compilation notes

`tsconfig.json` enables `experimentalDecorators` + `emitDecoratorMetadata`
for NestJS DI. These flags trigger _both_ Vite 8's Oxc transformer and
our SWC plugin — a conflict resolved by `oxc: false` in the main config
(see symptom 1 below). Module resolution is set to `bundler` so
TypeScript defers all resolution to Vite.

The packaging flow that matters:

1. Vite (in main + preload + renderer mode) builds bundles into
   `.vite/build/` and `.vite/renderer/`.
2. `@electron-forge/plugin-vite` injects a `packagerConfig.ignore` that
   strips everything outside `/.vite/...` from the staging dir.
3. `@electron/packager` copies the project to a staging dir applying that
   filter, then runs its own `prune` step (uses `galactus`) over
   `node_modules/`.
4. `@electron-forge/plugin-auto-unpack-natives` extracts `.node` files
   from the asar to `app.asar.unpacked/`.
5. The asar is built; makers package it for distribution.

Most of the errors below come from the interaction between steps 2–4 and
the bundler's externalization decisions in step 1.

## Symptom catalog

The runtime symptom is almost always the same:

```
Uncaught Exception:
Error: Cannot find module 'X'
Require stack:
- .../app.asar/.vite/build/main.js
```

Different modules (`tslib`, `rxjs`, `glob`, `minimatch`, `@oxc-project/runtime/helpers/...`, etc.) are different _causes_. Diagnose by category.

### 1. `@oxc-project/runtime/helpers/...`

**What it looks like.**

```
Cannot find module '@oxc-project/runtime/helpers/decorateMetadata'
Cannot find module '@oxc-project/runtime/helpers/decorate'
```

**Cause.** Vite 8 ships an Oxc-based TS/JSX transformer that auto-applies
its own legacy-decorator + `emitDecoratorMetadata` pass when those flags
are in `tsconfig.json`. That transform emits `require()` calls into
`@oxc-project/runtime`, which we don't ship. Meanwhile,
`unplugin-swc@1.5.9` only sets `esbuild: false` (legacy Vite 7 contract);
it does _not_ also set `oxc: false`. Both transformers run, and Oxc's
emit re-introduces the missing-runtime requires _on top of_ SWC's
already-correct output.

**Fix.** Add `oxc: false` to `vite.main.config.ts`:

```ts
export default defineConfig({
  oxc: false,
  // ...
});
```

This is exactly the change being landed upstream in
[unplugin-swc PR #337](https://github.com/unplugin/unplugin-swc/pull/337)
and matches Vite's v7→v8 migration guide ("`esbuild: false` does not have
effect any more. … set `oxc: false` instead"). When PR #337 merges, this
line can come out.

**Do NOT** "fix" this by installing `@oxc-project/runtime`. That's the
Vitest community's workaround for a different scenario (test-time only)
and it ships a Babel-derived helper package we don't need plus duplicates
SWC's transform.

### 2. `Cannot find module '<name>'` where `<name>` is a normal npm package

This is the broadest class. It has _several_ distinct sub-causes. The
flow below identifies which one you're hitting.

#### 2a. Plugin strips `node_modules` from the package

**What it looks like.** The packaged `app.asar` has only `/.vite/...`
and `/package.json` — no `/node_modules/` at all. _Every_ externalized
require fails on first launch.

**Cause.** `@electron-forge/plugin-vite` defaults its
`packagerConfig.ignore` to `(file) => !file.startsWith('/.vite')`,
assuming you bundled everything into `.vite/build/main.js`.

**Fix.** Provide our own `packagerConfig.ignore` in `forge.config.ts`
that lets `node_modules/` and `package.json` through. The packager's
own pruner then trims to production deps:

```ts
packagerConfig: {
  asar: true,
  ignore: (file) => {
    if (!file) return false;
    if (file === "/.vite" || file.startsWith("/.vite/")) return false;
    if (file === "/package.json") return false;
    if (file === "/node_modules" || file.startsWith("/node_modules/")) {
      return false;
    }
    return true;
  },
},
```

#### 2b. Asar contains empty module directories

**What it looks like.** `npx @electron/asar list <asar>` shows
`/node_modules/<pkg>` as a flat entry but no files inside it. Or the
size is suspiciously small (e.g., 12MB with hundreds of "modules" but
no contents).

**Cause.** `@electron/packager`'s copy filter has a special case for
`node_modules/`:

```js
if (pruner && name.startsWith("/node_modules/")) {
  if (await isModule(file)) {
    return pruner.pruneModule(name); // pruner decides
  } else {
    return filterFunc(name); // user's `ignore` applies
  }
}
```

`isModule(file)` is true _only_ for top-level module folders themselves.
For files _inside_ a module (`node_modules/typeorm/dist/index.js`), the
user's `ignore` is consulted.

If your `ignore` whitelists only specific module folders by path
(e.g., `/node_modules/better-sqlite3` and nothing else), the pruner keeps
the _folder_ of every production dep but your filter rejects every _file_
inside. You get directory shells with no contents.

**Fix.** Don't try to whitelist specific modules in `ignore`. Let
`/node_modules/` through wholesale and trust the pruner:

```ts
if (file === "/node_modules" || file.startsWith("/node_modules/")) {
  return false;
}
```

#### 2c. Peer dependency skipped by the pruner

**What it looks like.** `Cannot find module 'rxjs'` /
`Cannot find module 'dotenv'` / `Cannot find module 'path-to-regexp'`
where the package _is_ on disk in `node_modules/` but **0 files in the
asar** for that package.

**Cause.** The packager's pruner (`galactus`) walks `dependencies` from
`package.json`. It does **not** follow `peerDependencies`. Several
NestJS packages list common runtime deps as peers (`rxjs`, etc.); npm
installed them, but the pruner's walk doesn't reach them, so they're
excluded.

**Fix.** Declare each peer dep we actually need as a direct
`dependency`. The pattern repeats across the NestJS stack:

```sh
npm i rxjs dotenv path-to-regexp
```

Future occurrences: when adding a new `@nestjs/<package>`, check its
`peerDependencies` for non-optional entries and declare those that
aren't already in the dep tree.

#### 2d. Version conflict caused module to be _nested_

**What it looks like.** `Cannot find module 'glob'` (or similar) where
`node_modules/<pkg>/package.json` exists with the wrong major version,
and the version we actually want is at
`node_modules/<some-dep>/node_modules/<pkg>/`.

**Cause.** A devDep needed `pkg@7`; a production dep (TypeORM) needed
`pkg@10`. npm hoisted the older version to root and nested the newer one
under TypeORM. The pruner kept the nested copy. From `main.js` at
`/.vite/build/`, Node's resolver walks **up** the tree — it finds
`/node_modules/<pkg>` (v7, kept by pruner only if some prod dep wants
that version; otherwise pruned) and never peeks into sibling packages.
The nested copy is invisible.

**Fix.** Declare the package as a direct `dependency` with the version
your real consumer wants. npm hoists _that_ version to root.

```sh
npm i glob@^10
```

Side benefit: once it's in `dependencies`, our bundler's allowlist (see
_Bundling strategy_ below) lets Vite _bundle_ the package into
`main.js`, eliminating the runtime require entirely.

#### 2e. Cascading missing transitive deps (whack-a-mole)

**What it looks like.** Each fix surfaces a new missing module —
`glob` → `minimatch` → `brace-expansion` → `balanced-match` → ...

**Root cause.** The bundler's external rule is _too aggressive_.
Specifically, an `external` regex of the form "externalize anything not
in our `dependencies`" means each newly-bundled package's _own_
transitive `require()`s also get externalized, and each of those is the
next missing module.

**Fix.** Rewrite the `external` rule as an **explicit allowlist** of
what _must_ stay external — only:

- True native modules (have `.node` files, can't be bundled).
- Known _optional_ peer deps NestJS / TypeORM lazy-`require()` under
  `try/catch` (enumerated from each package's `peerDependenciesMeta`).

Everything else gets bundled. See _Bundling strategy_ below for the full
config. After the change, the bundle's runtime require list collapses
from ~50 specifiers to ~25, all of them either Node built-ins or
known-optional peers — and stays stable as we add more code.

## Bundling strategy

In `vite.main.config.ts`:

```ts
const NATIVE_MODULES = ["better-sqlite3", "bindings", "file-uri-to-path"];

const OPTIONAL_PEERS = [
  // NestJS optional platform / microservice / validation peers
  "@nestjs/microservices",
  "@nestjs/platform-express",
  "@nestjs/websockets",
  "class-transformer",
  "class-validator",
  // TypeORM driver + tooling peers we don't use
  "@google-cloud/spanner",
  "@sap/hana-client",
  "ioredis",
  "mongodb",
  "mssql",
  "mysql",
  "mysql2",
  "oracledb",
  "pg",
  "pg-native",
  "pg-query-stream",
  "react-native-sqlite-storage",
  "redis",
  "sql.js",
  "sqlite3",
  "ts-node",
  "typeorm-aurora-data-api-driver",
];

const EXTERNALS = [...NATIVE_MODULES, ...OPTIONAL_PEERS];

export default defineConfig({
  oxc: false,
  build: {
    rollupOptions: {
      external: [
        ...EXTERNALS,
        ...EXTERNALS.map((n) => new RegExp(`^${escape(n)}/`)),
      ],
    },
  },
  plugins: [
    swc.vite({
      jsc: {
        target: "esnext",
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
});
```

Maintenance rule for the lists:

- A new native module (with a `.node` file) → add to `NATIVE_MODULES`.
- A new package NestJS / TypeORM optionally requires under `try/catch`
  but we don't use → add to `OPTIONAL_PEERS`. Source: the consuming
  package's `peerDependenciesMeta` (`optional: true`) plus any
  hard-coded `require()` to a non-installed package.
- Anything else: leave it alone — it gets bundled.

## Diagnostic recipe for new errors

When `npm run make` produces a working artifact but launching it gives
`Cannot find module 'X'`:

1. Identify whether `X` is a Node built-in, electron, native, or
   normal npm package.
2. Check whether `X` is required from the bundle:
   ```sh
   grep -oE 'require\(`[^`]+`\)' .vite/build/main.js | sort -u | grep "X"
   ```
3. Check whether the package is on disk:
   ```sh
   ls node_modules/X
   ```
4. Check whether the package shipped with files in the asar:
   ```sh
   npx @electron/asar list out/forge-darwin-arm64/forge.app/Contents/Resources/app.asar | \
     grep "^/node_modules/X/" | wc -l
   ```
5. Cross-reference against the symptom catalog above:
   - 0 files on disk → 2c (peer dep, declare it).
   - On disk but wrong major version at root → 2d (declare with
     version that matches our real consumer).
   - On disk and correct version, but 0 files in asar → check whether
     the pruner might have a reason to drop it (most often 2c again).
   - On disk, correct version, files in asar, still failing → check
     subpath imports (`X/foo`) and the package's `exports` field;
     usually means the bundled importer is using a path the package
     doesn't expose.

## Verification script (recreate on demand)

We deliberately do _not_ keep this script in the repo (avoids
maintaining an extra build artifact). Recreate it any time the symptom
catalog above is suspected, by saving the file below and adding a
matching npm script.

**File**: `scripts/verify-asar-resolves.mjs`

```js
#!/usr/bin/env node
// Verify that every runtime require() inside the packaged main bundle is
// resolvable from main.js's location. Catches the class of bug where the
// bundle has `require('foo')` but `foo` was either not shipped (peer dep
// skipped by the pruner) or only nested under another package (invisible
// to Node's upward-only resolution).
//
// Usage: node scripts/verify-asar-resolves.mjs [path/to/app.asar]

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asarPath =
  process.argv[2] ??
  join(
    repoRoot,
    "out/forge-darwin-arm64/forge.app/Contents/Resources/app.asar",
  );

if (!existsSync(asarPath)) {
  console.error(`asar not found: ${asarPath}\nRun \`npm run make\` first.`);
  process.exit(2);
}

const mainJsPath = join(repoRoot, ".vite/build/main.js");
if (!existsSync(mainJsPath)) {
  console.error(`main bundle not found: ${mainJsPath}`);
  process.exit(2);
}
const mainJs = readFileSync(mainJsPath, "utf8");

const NODE_BUILTINS = new Set([
  "assert",
  "async_hooks",
  "buffer",
  "child_process",
  "cluster",
  "console",
  "constants",
  "crypto",
  "dgram",
  "diagnostics_channel",
  "dns",
  "domain",
  "events",
  "fs",
  "fs/promises",
  "http",
  "http2",
  "https",
  "inspector",
  "module",
  "net",
  "os",
  "path",
  "path/posix",
  "path/win32",
  "perf_hooks",
  "process",
  "punycode",
  "querystring",
  "readline",
  "repl",
  "stream",
  "stream/consumers",
  "stream/promises",
  "stream/web",
  "string_decoder",
  "sys",
  "timers",
  "timers/promises",
  "tls",
  "trace_events",
  "tty",
  "url",
  "util",
  "util/types",
  "v8",
  "vm",
  "wasi",
  "worker_threads",
  "zlib",
]);
const isBuiltin = (s) =>
  NODE_BUILTINS.has(s) || s.startsWith("node:") || s === "electron";

const specs = new Set();
for (const m of mainJs.matchAll(/require\(["'`]([^"'`]+)["'`]\)/g)) {
  const spec = m[1];
  if (spec.includes("$")) continue; // skip dynamic templates
  if (isBuiltin(spec)) continue;
  specs.add(spec);
}

const allEntries = spawnSync(
  "npx",
  ["--yes", "@electron/asar", "list", asarPath],
  { encoding: "utf8" },
);
if (allEntries.status !== 0) {
  console.error("Failed to list asar:", allEntries.stderr);
  process.exit(2);
}
const asarPaths = new Set(allEntries.stdout.split("\n"));

const candidateRoots = [
  "/.vite/build/node_modules",
  "/.vite/node_modules",
  "/node_modules",
];
const topLevel = (s) =>
  s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0];

// Keep this in sync with OPTIONAL_PEERS in vite.main.config.ts.
const optionalKnownToFail = new Set([
  "@nestjs/microservices",
  "@nestjs/platform-express",
  "@nestjs/websockets",
  "class-transformer",
  "class-validator",
  "@google-cloud/spanner",
  "@sap/hana-client",
  "ioredis",
  "mongodb",
  "mssql",
  "mysql",
  "mysql2",
  "oracledb",
  "pg",
  "pg-native",
  "pg-query-stream",
  "react-native-sqlite-storage",
  "redis",
  "sql.js",
  "sqlite3",
  "ts-node",
  "typeorm-aurora-data-api-driver",
]);

const missing = [];
const expectedFailures = [];
for (const spec of [...specs].sort()) {
  const pkg = topLevel(spec);
  const found = candidateRoots.some((root) =>
    asarPaths.has(`${root}/${pkg}/package.json`),
  );
  if (found) continue;
  if (optionalKnownToFail.has(pkg)) expectedFailures.push(spec);
  else missing.push(spec);
}

console.log(`Checked ${specs.size} runtime require() specifiers from main.js.`);
if (expectedFailures.length) {
  console.log(
    `\nOptional peers expected to fail at runtime: ${expectedFailures.length}`,
  );
  for (const s of expectedFailures) console.log(`  · ${s}`);
}
if (missing.length === 0) {
  console.log("\nAll non-optional requires resolve. ✓");
  process.exit(0);
}
console.log(
  `\nUnresolvable runtime requires (will crash on app launch): ${missing.length}`,
);
for (const s of missing) console.log(`  ✗ ${s}`);
console.log(
  `\nFix each by adding the missing package to package.json "dependencies"`,
);
console.log(
  `(or, if it should be optional, add it to OPTIONAL_PEERS in vite.main.config.ts).`,
);
process.exit(1);
```

**npm script** (in `package.json`):

```json
"make:verify": "node scripts/verify-asar-resolves.mjs"
```

**Use**:

```sh
npm run make
npm run make:verify
```

Outputs the count of runtime requires, lists optional peers expected to
fail (informational), and exits non-zero with a `MISSING:` list if any
non-optional require would crash on launch — with the suggested
remediation. Faster and more deterministic than booting the packaged app
and watching for `Cannot find module`.

## Order of operations when a new error appears

1. Read the symptom catalog above. 9/10 errors fit one of the buckets.
2. If symptom doesn't fit, run the diagnostic recipe.
3. If diagnostic confirms a missing-module class, recreate the
   verification script and run it for a complete picture rather than
   chasing one error at a time.
4. Apply the corresponding fix.
5. Rebuild (`rm -rf out && npm run make`), re-verify, boot the
   packaged app to confirm.

## Things that look like fixes but aren't

- _Installing `@oxc-project/runtime`_ — papers over duplicated
  decorator transforms. Fix the duplicate, don't ship the helper.
- _Setting `prune: false` on `packagerConfig`_ — ships dev deps,
  doubles the asar size, doesn't fix the real causes.
- _Pinning Vite to 7_ — backwards step; you'll redo this in 6 months
  when plugin-vite drops the v7 path.
- _Whitelisting specific modules in `ignore`_ — interacts incorrectly
  with the pruner's special case (see 2b). Use the wholesale
  whitelist.
- _Trying to `require('node_modules/<X>')` directly_ — Node's resolver
  doesn't peek into sibling package's `node_modules/`; only walks up.

## References

- Vite 8 announcement and v7→v8 migration guide.
- `unplugin-swc` issue [#210](https://github.com/unplugin/unplugin-swc/issues/210)
  and PR [#337](https://github.com/unplugin/unplugin-swc/pull/337).
- `@electron/packager` `copy-filter.js` and `prune.js` source for the
  module-vs-file filter behavior.
- NestJS package.json `peerDependenciesMeta` for the canonical
  optional-peer list.

## Forge plugins and security fuses

`forge.config.ts` registers four plugins:

1. **AutoUnpackNativesPlugin** — extracts `.node` files from the asar
   to `app.asar.unpacked/node_modules/`. Required for `better-sqlite3`.
2. **VitePlugin** — orchestrates the three Vite builds (main, preload,
   renderer) and wires HMR for dev mode.
3. **FusesPlugin** — applies Electron security fuses before code signing:
   - `RunAsNode: false` (prevents `ELECTRON_RUN_AS_NODE` abuse)
   - `EnableCookieEncryption: true`
   - `EnableEmbeddedAsarIntegrityValidation: true`
   - `OnlyLoadAppFromAsar: true` (sandboxing)
4. **Makers** — platform-specific distributables:
   - `MakerZIP` (macOS primary)
   - `MakerSquirrel` (Windows)
   - `MakerDeb`, `MakerRpm` (Linux)

### Renderer security posture

The `BrowserWindow` is configured with:
- `contextIsolation: true` — prevents prototype pollution
- `nodeIntegration: false` — no `require()` in renderer
- `sandbox: false` — allows native modules via preload but still isolated
- `titleBarStyle: "hidden"` — frameless macOS window with drag region
