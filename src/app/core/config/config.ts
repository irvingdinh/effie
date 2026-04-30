import { mkdirSync } from "fs";
import { homedir } from "os";
import { join } from "path";

export interface AppConfig {
  data: {
    dir: string;
  };
}

export const config = (): { root: AppConfig } => ({
  root: {
    data: {
      dir: ensureDataDir(),
    },
  },
});

const ensureDataDir = (): string => {
  let dir = join(homedir(), ".effie");
  if (process.env.DATA_DIR) {
    dir = process.env.DATA_DIR;
  }

  mkdirSync(dir, { recursive: true });

  return dir;
};
