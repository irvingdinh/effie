import {
  type RpcEnvelope,
  type RpcErrorCode,
  type RpcMethod,
  type RpcRequest,
  type RpcResponse,
} from "@/shared/rpc";

export class RpcError extends Error {
  constructor(
    public readonly code: RpcErrorCode | string,
    message: string,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

declare global {
  interface Window {
    api: {
      invoke: (method: string, payload: unknown) => Promise<RpcEnvelope>;
      on: (callback: (event: unknown) => void) => () => void;
    };
  }
}

export const rpc = async <M extends RpcMethod>(
  method: M,
  payload: RpcRequest<M>,
): Promise<RpcResponse<M>> => {
  const envelope = await window.api.invoke(method, payload);
  if (envelope.ok) {
    return envelope.data as RpcResponse<M>;
  }
  throw new RpcError(envelope.code, envelope.message);
};
