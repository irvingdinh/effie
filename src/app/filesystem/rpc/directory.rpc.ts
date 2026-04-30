import { Injectable } from "@nestjs/common";
import { readdirSync, statSync } from "fs";
import { homedir } from "os";
import { isAbsolute, join } from "path";

import { RpcError, RpcHandler } from "@/app/rpc";
import { rpcErrorCodes, type RpcRequest, type RpcResponse } from "@/shared/rpc";

@Injectable()
export class DirectoryRpc {
  @RpcHandler("filesystem.directory.list")
  list(
    payload: RpcRequest<"filesystem.directory.list">,
  ): RpcResponse<"filesystem.directory.list"> {
    const path = payload.path ?? homedir();
    if (!isAbsolute(path)) {
      throw new RpcError(
        rpcErrorCodes.pathNotAbsolute,
        "Directory path must be absolute.",
      );
    }

    let dirents;
    try {
      dirents = readdirSync(path, { withFileTypes: true });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        throw new RpcError(
          rpcErrorCodes.pathNotFound,
          `Directory not found: ${path}`,
        );
      }
      if (code === "ENOTDIR") {
        throw new RpcError(
          rpcErrorCodes.pathNotDirectory,
          `Path is not a directory: ${path}`,
        );
      }
      throw new RpcError(
        rpcErrorCodes.internal,
        `Failed to read directory: ${path}`,
      );
    }

    const entries = dirents.map((d) => {
      const absolutePath = join(path, d.name);
      let isDirectory = d.isDirectory();
      if (!isDirectory && d.isSymbolicLink()) {
        try {
          isDirectory = statSync(absolutePath).isDirectory();
        } catch {
          // dangling symlink — treat as non-directory
        }
      }
      return {
        name: d.name,
        absolutePath,
        isDirectory,
        isHidden: d.name.startsWith("."),
      };
    });

    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    return { path, entries };
  }
}
