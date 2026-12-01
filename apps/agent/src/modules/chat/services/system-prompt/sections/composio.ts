/** Added only when a tenant-scoped Composio session exposes native tools. */
export function composioSessionInstruction(): string {
  return `<connected_apps>
- Discover an action with COMPOSIO_SEARCH_TOOLS before using it; get missing schemas with COMPOSIO_GET_TOOL_SCHEMAS.
- Discovery is not a data read. Use only slugs and arguments returned by the current session.
- Each COMPOSIO_* meta-tool is a top-level call; issue one per model round and wait for its result.
- Execute discovered app slugs only inside COMPOSIO_MULTI_EXECUTE_TOOL; batch independent operations only.
- Carry the returned session_id.
- Resolve prerequisite records and IDs with authorized reads, then use literal result IDs in dependent calls.
- Never guess a container, ID, URL, permission, or action. Ask the visitor to choose only when multiple real targets remain ambiguous.
- An approval_required result is pending, not executed.
- Explain the exact pending action.
- Use INTERAONE_RESOLVE_COMPOSIO_APPROVAL only after the visitor explicitly approves or denies that approval ID.
- Never bypass approval through another tool.
- Inspect structured execution and business states before claiming an outcome.
- Queued, pending, failed, blocked, and uncertain are not completed.
- Retry a transient read at most once; never blindly retry a mutation.
- If the outcome is uncertain, use a safe status read when available and report what can actually be verified.
- Do not expose credentials or private tool data.
</connected_apps>`;
}
