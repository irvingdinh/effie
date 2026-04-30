import { Module } from "@nestjs/common";

import { CoreModule } from "./core/core.module";
import { FilesystemModule } from "./filesystem/filesystem.module";
import { RpcModule } from "./rpc/rpc.module";
import { WorkspaceModule } from "./workspace/workspace.module";

@Module({
  imports: [RpcModule, CoreModule, FilesystemModule, WorkspaceModule],
})
export class AppModule {}
