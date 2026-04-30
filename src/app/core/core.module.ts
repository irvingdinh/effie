import { Module } from "@nestjs/common";

import { modules } from "@/app/core/modules";

@Module({
  imports: [...modules],
})
export class CoreModule {}
