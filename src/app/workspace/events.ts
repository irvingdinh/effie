/**
 * Cross-cutting workspace lifecycle events. Listeners attach via
 * `@OnEvent(WorkspaceEvents.deleted)` and receive the matching payload
 * type below. All workspace-deletion side-effects (thread cleanup now;
 * JSONL files, attachment dirs, claude-session pointers later) hook the
 * same event so the workspace service stays unaware of its consumers.
 */
export const WorkspaceEvents = {
  deleted: "workspace.deleted",
  // WHY: emitted both for single thread deletes and per-thread inside the
  // workspace cascade. JSONL/attachment cleanup hooks listen to this event
  // and never touch the threads table — sidesteps listener-ordering races
  // with `ThreadService.onWorkspaceDeleted` (which also reacts to
  // `workspace.deleted`).
  threadDeleted: "workspace.thread.deleted",
} as const;

export interface WorkspaceDeletedPayload {
  id: string;
}

export interface ThreadDeletedPayload {
  id: string;
}
