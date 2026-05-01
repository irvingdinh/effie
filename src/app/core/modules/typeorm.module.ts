import { ConfigService } from "@nestjs/config";
import { TypeOrmModule, TypeOrmModuleOptions } from "@nestjs/typeorm";
import { join } from "path";

import { AppConfig } from "../config/config";
import { entities } from "../entities";

export const typeormForRoot = TypeOrmModule.forRootAsync({
  useFactory: (configService: ConfigService): TypeOrmModuleOptions => {
    const config = configService.get<AppConfig>("root")!;

    return {
      type: "better-sqlite3",
      database: join(config.data.dir, "database.sqlite"),
      entities: [...entities],
      // WHY: schema may wipe between releases — see IDEA.md "Personal-tool
      // stability bar" and DECISIONS.md "synchronize: true is intentional".
      synchronize: true,
    };
  },
  inject: [ConfigService],
});

export const typeormForFeature = TypeOrmModule.forFeature([...entities]);
