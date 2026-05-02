export const PUSH_CHANNEL = "push";

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "tool_result"; tool_use_id: string; content: unknown };

export interface TurnResult {
  sessionId: string;
  durationMs?: number;
  totalCostUsd?: number;
}

export type PushEvent =
  | { type: "turn.started"; threadId: string; workspaceId: string }
  | { type: "turn.content"; threadId: string; block: ContentBlock }
  | { type: "turn.completed"; threadId: string; result: TurnResult }
  | { type: "turn.error"; threadId: string; error: string }
  | { type: "turn.cancelled"; threadId: string }
  | {
      type: "thread.renamed";
      threadId: string;
      workspaceId: string;
      name: string;
    };
