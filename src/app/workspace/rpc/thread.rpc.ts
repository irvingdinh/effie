import { Injectable } from "@nestjs/common";

import { RpcHandler } from "@/app/rpc";
import { ThreadService } from "@/app/workspace/services/thread.service";
import type { RpcRequest, RpcResponse, Thread } from "@/shared/rpc";

@Injectable()
export class ThreadRpc {
  constructor(private readonly threadService: ThreadService) {}

  @RpcHandler("workspace.thread.create")
  async create(
    payload: RpcRequest<"workspace.thread.create">,
  ): Promise<RpcResponse<"workspace.thread.create">> {
    const entity = await this.threadService.create(payload);
    return toDto(entity);
  }

  @RpcHandler("workspace.thread.list")
  async list(
    payload: RpcRequest<"workspace.thread.list">,
  ): Promise<RpcResponse<"workspace.thread.list">> {
    const entities = await this.threadService.list(payload);
    return entities.map(toDto);
  }

  @RpcHandler("workspace.thread.rename")
  async rename(
    payload: RpcRequest<"workspace.thread.rename">,
  ): Promise<RpcResponse<"workspace.thread.rename">> {
    const entity = await this.threadService.rename(payload.id, payload.name);
    return toDto(entity);
  }

  @RpcHandler("workspace.thread.delete")
  async delete(
    payload: RpcRequest<"workspace.thread.delete">,
  ): Promise<RpcResponse<"workspace.thread.delete">> {
    return this.threadService.delete(payload.id);
  }
}

// Presentation ≠ persistence: this DTO mapping is the explicit boundary
// between the TypeORM entity and the wire shape, even though the two are
// field-identical today. Keeping it here means future entity-only fields
// (e.g. internal `jsonlPath`, soft-delete flags) stay off the wire by
// default — opt-in to expose, not opt-out to hide.
const toDto = (entity: {
  id: string;
  workspaceId: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  lastActivityAt: Date;
}): Thread => ({
  id: entity.id,
  workspaceId: entity.workspaceId,
  name: entity.name,
  createdAt: entity.createdAt,
  updatedAt: entity.updatedAt,
  lastActivityAt: entity.lastActivityAt,
});
