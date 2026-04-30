import { Module } from "@nestjs/common";

import { CoreModule } from "@/app/core/core.module";
import { rpcs } from "@/app/filesystem/rpc";

@Module({
  imports: [CoreModule],
  providers: [...rpcs],
})
export class FilesystemModule {}
