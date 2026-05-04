import { Injectable } from "@nestjs/common";

import { RpcHandler } from "@/app/rpc";
import { MessageService } from "@/app/workspace/services/message.service";
import { TurnRegistryService } from "@/app/workspace/services/turn-registry.service";
import type { RpcRequest, RpcResponse, Thread } from "@/shared/rpc";

@Injectable()
export class MessageRpc {
  constructor(
    private readonly messageService: MessageService,
    private readonly turnRegistry: TurnRegistryService,
  ) {}

  @RpcHandler("workspace.thread.start")
  async start(
    payload: RpcRequest<"workspace.thread.start">,
  ): Promise<RpcResponse<"workspace.thread.start">> {
    const { thread, userMessage } = await this.messageService.start(payload);
    return {
      thread: this.toThreadDto(thread),
      userMessage,
    };
  }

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

  // WHY: duplicates ThreadRpc.toDto — intentional at 2 call sites.
  // ThreadRpc owns the canonical shape; keep in sync if Thread changes.
  private toThreadDto(entity: {
    id: string;
    workspaceId: string;
    name: string;
    createdAt: Date;
    updatedAt: Date;
    lastActivityAt: Date;
    model?: string | null;
    effort?: string | null;
    permissionMode?: string | null;
  }): Thread {
    return {
      id: entity.id,
      workspaceId: entity.workspaceId,
      name: entity.name,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      lastActivityAt: entity.lastActivityAt,
      status: this.turnRegistry.status(entity.id),
      model: (entity.model as Thread["model"]) ?? null,
      effort: (entity.effort as Thread["effort"]) ?? null,
      permissionMode:
        (entity.permissionMode as Thread["permissionMode"]) ?? null,
    };
  }
}
