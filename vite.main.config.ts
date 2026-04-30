import swc from "unplugin-swc";
import { defineConfig } from "vite";

const escapeRegex = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Native modules with .node bindings — must load from node_modules at
// runtime. AutoUnpackNativesPlugin extracts their .node files out of
// app.asar at package time so dlopen can find them.
const NATIVE_MODULES = ["better-sqlite3", "bindings", "file-uri-to-path"];

// Optional peer dependencies that NestJS / TypeORM lazily require() under
// try/catch and we never use. Vite would fail to resolve them at build time
// if we let it try — externalizing leaves them as runtime require()s that
// throw, and NestJS / TypeORM swallow the failures internally.
//
// Sourced from peerDependenciesMeta where optional: true in:
//   @nestjs/common, @nestjs/core, typeorm
const OPTIONAL_PEERS = [
  // NestJS optional platform / microservice / validation peers
  "@nestjs/microservices",
  "@nestjs/platform-express",
  "@nestjs/websockets",
  "class-transformer",
  "class-validator",
  // TypeORM driver + tooling peers (we use better-sqlite3, the rest stay out)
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

// https://vitejs.dev/config
export default defineConfig({
  // Vite 8 enabled an Oxc-based TS/decorator transformer by default, which
  // auto-applies its own legacy-decorator + emitDecoratorMetadata pass on
  // top of unplugin-swc and emits `require("@oxc-project/runtime/helpers/...")`
  // calls into the bundle. Disabling Oxc here lets SWC own the transform
  // and keeps the bundle self-contained (SWC inlines its decorator helpers).
  // Tracking upstream fix: https://github.com/unplugin/unplugin-swc/pull/337
  oxc: false,
  build: {
    rollupOptions: {
      external: [
        // Bare-name match (e.g. `better-sqlite3`)
        ...EXTERNALS,
        // Subpath match (e.g. `@nestjs/microservices/microservices-module`)
        ...EXTERNALS.map((name) => new RegExp(`^${escapeRegex(name)}/`)),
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
