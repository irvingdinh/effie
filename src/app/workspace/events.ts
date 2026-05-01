/**
 * Cross-cutting workspace lifecycle events. Listeners attach via
 * `@OnEvent(WorkspaceEvents.deleted)` and receive the matching payload
 * type below. All workspace-deletion side-effects (thread cleanup now;
 * JSONL files, attachment dirs, claude-session pointers later) hook the
 * same event so the workspace service stays unaware of its consumers.
 */
export const WorkspaceEvents = {
  deleted: "workspace.deleted",
} as const;

export interface WorkspaceDeletedPayload {
  id: string;
}
