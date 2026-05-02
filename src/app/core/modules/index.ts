import { eventEmitterModule } from "@/app/core/modules/event-emitter.module";
import { PushModule } from "@/app/core/modules/push.module";
import {
  typeormForFeature,
  typeormForRoot,
} from "@/app/core/modules/typeorm.module";

import { configModule } from "./config.module";

export const modules = [
  configModule,
  eventEmitterModule,
  PushModule,
  typeormForRoot,
  typeormForFeature,
];
