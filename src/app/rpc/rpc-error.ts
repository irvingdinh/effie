import type { RpcErrorCode } from "@/shared/rpc";

export class RpcError extends Error {
  constructor(
    public readonly code: RpcErrorCode | string,
    message: string,
  ) {
    super(message);
    this.name = "RpcError";
  }
}
