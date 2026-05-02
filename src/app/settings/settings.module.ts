import { Module } from "@nestjs/common";

import { CoreModule } from "@/app/core/core.module";

import { rpcs } from "./rpc";
import { services } from "./services";

@Module({
  imports: [CoreModule],
  providers: [...rpcs, ...services],
  exports: [...services],
})
export class SettingsModule {}
