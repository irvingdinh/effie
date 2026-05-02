import { ClaudeCliService } from "@/app/workspace/services/claude-cli.service";
import { MessageService } from "@/app/workspace/services/message.service";
import { MessageStorageService } from "@/app/workspace/services/message-storage.service";
import { TemplateService } from "@/app/workspace/services/template.service";
import { ThreadService } from "@/app/workspace/services/thread.service";
import { TurnRegistryService } from "@/app/workspace/services/turn-registry.service";
import { WorkspaceService } from "@/app/workspace/services/workspace.service";

export const services = [
  ClaudeCliService,
  MessageService,
  MessageStorageService,
  TemplateService,
  ThreadService,
  TurnRegistryService,
  WorkspaceService,
];
