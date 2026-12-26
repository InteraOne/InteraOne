export interface ListConversationsOptions {
  status?: string;
  channel?: "threads";
  limit?: number;
  offset?: number;
  assignedTo?: string | null;
  userId?: string;
  /** Only unassigned conversations the AI is handling without escalation. */
  aiHandled?: boolean;
}

export interface RouteConversationInput {
  agentId?: string;
  reason?: string;
}
