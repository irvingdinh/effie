import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { DiscoveryService, MetadataScanner } from "@nestjs/core";
import { ipcMain } from "electron";

import {
  RPC_CHANNEL,
  rpcContract,
  type RpcEnvelope,
  rpcErrorCodes,
  type RpcMethod,
} from "@/shared/rpc";

import { RpcError } from "./rpc-error";
import { RPC_HANDLER_METADATA } from "./rpc-handler.decorator";

type Handler = (payload: unknown) => unknown | Promise<unknown>;

/**
 * RpcDispatcher
 * -------------
 * The single bridge between the renderer's `window.api.invoke(method, payload)`
 * call and Nest providers in the main process.
 *
 * Two responsibilities:
 *
 *  1. Discovery (one-time, on app bootstrap)
 *     Walk every Nest provider, find methods marked with `@RpcHandler("...")`,
 *     and index them by method name. Adding a new RPC handler is therefore
 *     only "decorate the method + register the provider in its module" — no
 *     manual wiring at the dispatcher.
 *
 *  2. Dispatch (per renderer call)
 *     Receive an envelope from the renderer, look up the handler, validate
 *     the request and response with the shared zod contract, and return a
 *     `{ ok: true, data } | { ok: false, code, message }` wire envelope.
 *     Raw thrown `Error` instances are not reliably structured-cloneable
 *     across IPC, so we always serialise into the envelope shape and let the
 *     renderer-side helper re-throw an `RpcError` from `{ ok: false }`.
 */
@Injectable()
export class RpcDispatcher implements OnApplicationBootstrap {
  private readonly logger = new Logger(RpcDispatcher.name);
  private readonly handlers = new Map<RpcMethod, Handler>();

  constructor(
    private readonly discoveryService: DiscoveryService,
    private readonly metadataScanner: MetadataScanner,
  ) {}

  // Bootstrap runs once, after every module's `onModuleInit` has finished —
  // so DiscoveryService.getProviders() sees the full provider graph.
  onApplicationBootstrap() {
    this.collectHandlers();

    // `removeHandler` is idempotent — guards against hot-reload double-binds.
    ipcMain.removeHandler(RPC_CHANNEL);
    ipcMain.handle(RPC_CHANNEL, (_event, payload) => this.dispatch(payload));

    this.logger.log(
      `Registered ${this.handlers.size} RPC handler${
        this.handlers.size === 1 ? "" : "s"
      }`,
    );
  }

  /**
   * Walk every provider's prototype, look for methods carrying the
   * `RPC_HANDLER_METADATA` reflect-metadata key (set by `@RpcHandler(...)`),
   * and bind them into the dispatch table.
   *
   * Two methods may not declare the same RPC name — we throw at bootstrap so
   * collisions surface immediately rather than silently shadowing.
   */
  private collectHandlers() {
    const providers = this.discoveryService.getProviders();
    for (const wrapper of providers) {
      const { instance } = wrapper;
      if (!instance || typeof instance !== "object") continue;

      const prototype = Object.getPrototypeOf(instance);
      if (!prototype) continue;

      for (const methodName of this.metadataScanner.getAllMethodNames(
        prototype,
      )) {
        const fn = (instance as Record<string, unknown>)[methodName];
        if (typeof fn !== "function") continue;

        const method = Reflect.getMetadata(RPC_HANDLER_METADATA, fn) as
          | RpcMethod
          | undefined;
        if (!method) continue;

        if (this.handlers.has(method)) {
          throw new Error(`Duplicate RPC handler registered for "${method}"`);
        }

        // Bind `this` to the provider instance so the handler can use DI'd
        // dependencies on the class.
        this.handlers.set(method, (payload) =>
          (fn as (arg: unknown) => unknown).call(instance, payload),
        );
      }
    }
  }

  /**
   * Per-call flow:
   *   1. Look up the contract entry (zod schemas) for the requested method.
   *   2. Look up the bound handler.
   *   3. Parse the request with zod (defends against malformed payloads).
   *   4. Run the handler.
   *   5. Parse the response with zod (defends against backend bugs).
   *   6. Wrap as `{ ok: true, data }`.
   *
   * Any thrown `RpcError` is converted to `{ ok: false, code, message }` with
   * its typed code preserved so the renderer can branch on the failure mode.
   * Anything else — zod errors, unexpected throws — is collapsed to
   * `{ ok: false, code: INTERNAL, message }` and logged.
   */
  private async dispatch(request: unknown): Promise<RpcEnvelope> {
    try {
      const { method, payload } = (request ?? {}) as {
        method?: RpcMethod;
        payload?: unknown;
      };
      if (!method) {
        return {
          ok: false,
          code: rpcErrorCodes.internal,
          message: "Missing 'method' in RPC request",
        };
      }
      const contract = rpcContract[method];
      if (!contract) {
        return {
          ok: false,
          code: rpcErrorCodes.unknownMethod,
          message: `Unknown RPC method: ${String(method)}`,
        };
      }
      const handler = this.handlers.get(method);
      if (!handler) {
        return {
          ok: false,
          code: rpcErrorCodes.unknownMethod,
          message: `No handler registered for ${method}`,
        };
      }

      const parsedRequest = contract.request.parse(payload);
      const result = await handler(parsedRequest);
      const parsedResponse = contract.response.parse(result);
      return { ok: true, data: parsedResponse };
    } catch (error) {
      if (error instanceof RpcError) {
        return { ok: false, code: error.code, message: error.message };
      }
      this.logger.error(error);
      const message =
        error instanceof Error ? error.message : "Internal RPC error";
      return { ok: false, code: rpcErrorCodes.internal, message };
    }
  }
}
