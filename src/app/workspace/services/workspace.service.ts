import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { statSync } from "fs";
import { isAbsolute } from "path";
import { Repository } from "typeorm";

import { WorkspaceEntity } from "@/app/core/entities/workspace.entity";
import { RpcError } from "@/app/rpc";
import {
  type WorkspaceDeletedPayload,
  WorkspaceEvents,
} from "@/app/workspace/events";
import { rpcErrorCodes, WORKSPACE_NAME_MAX_LENGTH } from "@/shared/rpc";

@Injectable()
export class WorkspaceService {
  constructor(
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(input: { name: string; cwd: string }): Promise<WorkspaceEntity> {
    const cwd = input.cwd;

    if (!isAbsolute(cwd)) {
      throw new RpcError(
        rpcErrorCodes.pathNotAbsolute,
        "Workspace folder must be an absolute path.",
      );
    }

    let stat;
    try {
      stat = statSync(cwd);
    } catch {
      throw new RpcError(
        rpcErrorCodes.pathNotFound,
        `Folder does not exist: ${cwd}`,
      );
    }
    if (!stat.isDirectory()) {
      throw new RpcError(
        rpcErrorCodes.pathNotDirectory,
        `Path is not a directory: ${cwd}`,
      );
    }

    const trimmed = input.name.trim();
    if (trimmed.length === 0) {
      throw new RpcError(
        rpcErrorCodes.validation,
        "Workspace name is required.",
      );
    }
    const name = trimmed.slice(0, WORKSPACE_NAME_MAX_LENGTH);

    const entity = this.workspaceRepository.create({
      id: randomUUID(),
      name,
      cwd,
    });
    return this.workspaceRepository.save(entity);
  }

  list(): Promise<WorkspaceEntity[]> {
    return this.workspaceRepository.find({
      order: { name: "ASC", id: "ASC" },
    });
  }

  async delete(id: string): Promise<{ id: string }> {
    const exists = await this.workspaceRepository.exists({ where: { id } });
    if (!exists) {
      throw new RpcError(rpcErrorCodes.notFound, `Workspace not found: ${id}`);
    }

    // WHY: emit before delete — a listener failure rejects the cascade
    // with all rows intact, instead of after with orphans. See
    // DECISIONS.md "Cross-module events".
    const payload: WorkspaceDeletedPayload = { id };
    await this.eventEmitter.emitAsync(WorkspaceEvents.deleted, payload);

    await this.workspaceRepository.delete({ id });
    return { id };
  }
}
