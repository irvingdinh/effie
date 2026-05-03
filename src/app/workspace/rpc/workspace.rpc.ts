import { Injectable } from "@nestjs/common";

import { RpcHandler } from "@/app/rpc";
import { WorkspaceService } from "@/app/workspace/services/workspace.service";
import type { RpcRequest, RpcResponse, Workspace } from "@/shared/rpc";

@Injectable()
export class WorkspaceRpc {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @RpcHandler("workspace.workspace.create")
  async create(
    payload: RpcRequest<"workspace.workspace.create">,
  ): Promise<RpcResponse<"workspace.workspace.create">> {
    const entity = await this.workspaceService.create(payload);
    return toDto(entity);
  }

  @RpcHandler("workspace.workspace.list")
  async list(): Promise<RpcResponse<"workspace.workspace.list">> {
    const entities = await this.workspaceService.list();
    return entities.map(toDto);
  }

  @RpcHandler("workspace.workspace.delete")
  delete(
    payload: RpcRequest<"workspace.workspace.delete">,
  ): Promise<RpcResponse<"workspace.workspace.delete">> {
    return this.workspaceService.delete(payload.id);
  }

  @RpcHandler("workspace.navigator.list")
  async navigatorList(): Promise<RpcResponse<"workspace.navigator.list">> {
    const { workspaces, threads } = await this.workspaceService.listForNavigator();
    return {
      workspaces: workspaces.map(toDto),
      threads,
    };
  }
}

const toDto = (entity: {
  id: string;
  name: string;
  cwd: string;
}): Workspace => ({
  id: entity.id,
  name: entity.name,
  cwd: entity.cwd,
});
