import { Injectable } from "@nestjs/common";

import { RpcHandler } from "@/app/rpc";
import { MessageService } from "@/app/workspace/services/message.service";
import type { RpcRequest, RpcResponse } from "@/shared/rpc";

@Injectable()
export class MessageRpc {
  constructor(private readonly messageService: MessageService) {}

  @RpcHandler("workspace.message.send")
  send(
    payload: RpcRequest<"workspace.message.send">,
  ): Promise<RpcResponse<"workspace.message.send">> {
    return this.messageService.send(payload);
  }

  @RpcHandler("workspace.message.stop")
  stop(
    payload: RpcRequest<"workspace.message.stop">,
  ): RpcResponse<"workspace.message.stop"> {
    return this.messageService.stop(payload);
  }

  @RpcHandler("workspace.message.list")
  list(
    payload: RpcRequest<"workspace.message.list">,
  ): Promise<RpcResponse<"workspace.message.list">> {
    return this.messageService.list(payload);
  }
}
