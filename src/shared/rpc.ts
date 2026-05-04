import { z } from "zod";

export const WORKSPACE_NAME_MAX_LENGTH = 127;
export const THREAD_NAME_MAX_LENGTH = 127;

export const modelOptions = [
  "claude-haiku-4-5",
  "claude-sonnet-latest[1m]",
  "claude-opus-latest[1m]",
] as const;

export const effortOptions = ["low", "medium", "high", "xhigh", "max"] as const;

export const permissionModeOptions = ["auto", "bypassPermissions"] as const;

export const DEFAULT_MODEL: ThreadModel = "claude-opus-latest[1m]";
export const DEFAULT_EFFORT: ThreadEffort = "max";
export const DEFAULT_PERMISSION_MODE: ThreadPermissionMode = "bypassPermissions";

export const threadModelSchema = z.enum(modelOptions);
export const threadEffortSchema = z.enum(effortOptions);
export const threadPermissionModeSchema = z.enum(permissionModeOptions);

export type ThreadModel = z.infer<typeof threadModelSchema>;
export type ThreadEffort = z.infer<typeof threadEffortSchema>;
export type ThreadPermissionMode = z.infer<typeof threadPermissionModeSchema>;

export const threadSettingsSchema = z.object({
  model: threadModelSchema,
  effort: threadEffortSchema,
  permissionMode: threadPermissionModeSchema,
});

export type ThreadSettings = z.infer<typeof threadSettingsSchema>;

export const settingsSchema = z.object({
  claude: z
    .object({
      path: z.string().optional(),
    })
    .default({}),
  env: z.record(z.string(), z.string()).default({}),
});

export type Settings = z.infer<typeof settingsSchema>;

export const healthCheckResponseSchema = z.object({
  claudePath: z.string(),
  version: z.string().nullable(),
  auth: z
    .object({
      loggedIn: z.boolean(),
      authMethod: z.string(),
      apiProvider: z.string(),
    })
    .nullable(),
  error: z.string().nullable(),
});

export const workspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  cwd: z.string(),
});

export type Workspace = z.infer<typeof workspaceSchema>;

export const threadSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
  lastActivityAt: z.date(),
  status: z.enum(["idle", "in_progress"]).default("idle"),
  model: threadModelSchema.nullable(),
  effort: threadEffortSchema.nullable(),
  permissionMode: threadPermissionModeSchema.nullable(),
});

export type Thread = z.infer<typeof threadSchema>;

export const messageRoleSchema = z.enum(["user", "assistant"]);

export const messageSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  role: messageRoleSchema,
  content: z.string(),
  createdAt: z.date(),
});

export type Message = z.infer<typeof messageSchema>;
export type MessageRole = z.infer<typeof messageRoleSchema>;

const workspaceWorkspaceCreate = {
  request: z.object({
    name: z.string(),
    cwd: z.string(),
  }),
  response: workspaceSchema,
};

const workspaceWorkspaceList = {
  request: z.object({}),
  response: z.array(workspaceSchema),
};

const workspaceWorkspaceDelete = {
  request: z.object({
    id: z.string(),
  }),
  response: z.object({
    id: z.string(),
  }),
};

const workspaceThreadStart = {
  request: z.object({
    workspaceId: z.string(),
    content: z.string().min(1),
    settings: threadSettingsSchema.optional(),
  }),
  response: z.object({
    thread: threadSchema,
    userMessage: messageSchema,
  }),
};

const workspaceThreadList = {
  request: z.object({
    workspaceId: z.string(),
  }),
  response: z.array(threadSchema),
};

const workspaceThreadRename = {
  request: z.object({
    id: z.string(),
    name: z.string(),
  }),
  response: threadSchema,
};

const workspaceThreadDelete = {
  request: z.object({
    id: z.string(),
  }),
  response: z.object({
    id: z.string(),
  }),
};

const workspaceMessageSend = {
  request: z.object({
    threadId: z.string(),
    content: z.string().min(1),
    settings: threadSettingsSchema.optional(),
  }),
  response: z.object({
    userMessage: messageSchema,
  }),
};

const workspaceMessageList = {
  request: z.object({
    threadId: z.string(),
  }),
  response: z.array(messageSchema),
};

const workspaceMessageStop = {
  request: z.object({
    threadId: z.string(),
  }),
  response: z.object({
    cancelled: z.boolean(),
  }),
};

export const directoryEntrySchema = z.object({
  name: z.string(),
  absolutePath: z.string(),
  isDirectory: z.boolean(),
  isHidden: z.boolean(),
});

export type DirectoryEntry = z.infer<typeof directoryEntrySchema>;

const settingsSettingsGet = {
  request: z.object({}),
  response: settingsSchema,
};

const settingsSettingsUpdate = {
  request: settingsSchema,
  response: settingsSchema,
};

const settingsHealthCheck = {
  request: z.object({}),
  response: healthCheckResponseSchema,
};

const navigatorThreadSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
  lastActivityAt: z.date(),
  workspaceName: z.string(),
});

export type NavigatorThread = z.infer<typeof navigatorThreadSchema>;

const workspaceNavigatorList = {
  request: z.object({}),
  response: z.object({
    workspaces: z.array(workspaceSchema),
    threads: z.array(navigatorThreadSchema),
  }),
};

const filesystemDirectoryList = {
  // `path` is optional; when omitted, the backend lists the user's
  // home directory and returns the resolved path in the response.
  request: z.object({
    path: z.string().optional(),
  }),
  response: z.object({
    path: z.string(),
    entries: z.array(directoryEntrySchema),
  }),
};

const rendererExportPng = {
  request: z.object({
    dataUrl: z.string().refine((s) => s.startsWith("data:image/png;base64,")),
    suggestedName: z.string().optional(),
  }),
  response: z.object({
    saved: z.boolean(),
    path: z.string().optional(),
  }),
};

// RPC method names follow the convention `<module>.<object>.<action>`:
//   - module: bounded context (workspace, filesystem, ...)
//   - object: resource type within the module (workspace, directory, file, ...)
//   - action: verb (create, list, delete, read, ...)
export const rpcContract = {
  "workspace.workspace.create": workspaceWorkspaceCreate,
  "workspace.workspace.list": workspaceWorkspaceList,
  "workspace.workspace.delete": workspaceWorkspaceDelete,
  "workspace.thread.start": workspaceThreadStart,
  "workspace.thread.list": workspaceThreadList,
  "workspace.thread.rename": workspaceThreadRename,
  "workspace.thread.delete": workspaceThreadDelete,
  "workspace.message.send": workspaceMessageSend,
  "workspace.message.list": workspaceMessageList,
  "workspace.message.stop": workspaceMessageStop,
  "workspace.navigator.list": workspaceNavigatorList,
  "settings.settings.get": settingsSettingsGet,
  "settings.settings.update": settingsSettingsUpdate,
  "settings.health.check": settingsHealthCheck,
  "filesystem.directory.list": filesystemDirectoryList,
  "renderer.export.png": rendererExportPng,
} as const;

export type RpcContract = typeof rpcContract;
export type RpcMethod = keyof RpcContract;

export type RpcRequest<M extends RpcMethod> = z.infer<
  RpcContract[M]["request"]
>;
export type RpcResponse<M extends RpcMethod> = z.infer<
  RpcContract[M]["response"]
>;

export const RPC_CHANNEL = "rpc";

export type RpcEnvelope =
  | { ok: true; data: unknown }
  | { ok: false; code: string; message: string };

export const rpcErrorCodes = {
  unknownMethod: "UNKNOWN_METHOD",
  notFound: "NOT_FOUND",
  internal: "INTERNAL",
  validation: "VALIDATION",
  pathNotAbsolute: "PATH_NOT_ABSOLUTE",
  pathNotFound: "PATH_NOT_FOUND",
  pathNotDirectory: "PATH_NOT_DIRECTORY",
  claudeCli: "CLAUDE_CLI",
  turnInProgress: "TURN_IN_PROGRESS",
} as const;

export type RpcErrorCode = (typeof rpcErrorCodes)[keyof typeof rpcErrorCodes];
