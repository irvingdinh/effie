import { Injectable } from "@nestjs/common";

import { RpcHandler } from "@/app/rpc";
import { ThreadService } from "@/app/workspace/services/thread.service";
import { TurnRegistryService } from "@/app/workspace/services/turn-registry.service";
import type { RpcRequest, RpcResponse, Thread } from "@/shared/rpc";

@Injectable()
export class ThreadRpc {
  constructor(
    private readonly threadService: ThreadService,
    private readonly turnRegistry: TurnRegistryService,
  ) {}

  @RpcHandler("workspace.thread.list")
  async list(
    payload: RpcRequest<"workspace.thread.list">,
  ): Promise<RpcResponse<"workspace.thread.list">> {
    const entities = await this.threadService.list(payload);
    return entities.map((e) => this.toDto(e));
  }

  @RpcHandler("workspace.thread.rename")
  async rename(
    payload: RpcRequest<"workspace.thread.rename">,
  ): Promise<RpcResponse<"workspace.thread.rename">> {
    const entity = await this.threadService.rename(payload.id, payload.name);
    return this.toDto(entity);
  }

  @RpcHandler("workspace.thread.delete")
  async delete(
    payload: RpcRequest<"workspace.thread.delete">,
  ): Promise<RpcResponse<"workspace.thread.delete">> {
    return this.threadService.delete(payload.id);
  }

  private toDto(entity: {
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
