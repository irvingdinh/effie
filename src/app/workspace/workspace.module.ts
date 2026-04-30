import { Module } from "@nestjs/common";

import { CoreModule } from "@/app/core/core.module";
import { typeormForFeature } from "@/app/core/modules/typeorm.module";
import { rpcs } from "@/app/workspace/rpc";
import { services } from "@/app/workspace/services";

@Module({
  imports: [CoreModule, typeormForFeature],
  providers: [...rpcs, ...services],
  exports: [...services],
})
export class WorkspaceModule {}
