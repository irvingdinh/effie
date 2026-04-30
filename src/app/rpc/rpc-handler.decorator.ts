import { SetMetadata } from "@nestjs/common";

import type { RpcMethod } from "@/shared/rpc";

export const RPC_HANDLER_METADATA = "rpc:handler";

export const RpcHandler = (method: RpcMethod) =>
  SetMetadata(RPC_HANDLER_METADATA, method);
