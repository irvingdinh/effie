import { Global, Module } from "@nestjs/common";

import { PushService } from "@/app/core/services/push.service";

@Global()
@Module({
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
