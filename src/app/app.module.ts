import { Module } from "@nestjs/common";

import { CoreModule } from "./core/core.module";
import { FilesystemModule } from "./filesystem/filesystem.module";
import { RpcModule } from "./rpc/rpc.module";
import { SettingsModule } from "./settings/settings.module";
import { WorkspaceModule } from "./workspace/workspace.module";

@Module({
  imports: [
    RpcModule,
    CoreModule,
    FilesystemModule,
    SettingsModule,
    WorkspaceModule,
  ],
})
export class AppModule {}
