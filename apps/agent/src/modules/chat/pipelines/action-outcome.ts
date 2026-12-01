type Step = { toolName: string; result: unknown; error?: string };

export function customActionOutcomeNotice(steps: Step[], names: Set<string>): string | null {
  const actionSteps = steps.filter((step) => names.has(step.toolName));
  const last = actionSteps.at(-1);
  if (!last) return null;
  const state = last.result && typeof last.result === "object"
    ? last.result as Record<string, unknown> : {};
  const status = String(state.status || "");
  if (status === "approval_required") {
    const id = typeof state.approvalId === "string" ? state.approvalId : "";
    return id
      ? `This action has not run. Reply exactly "approve ${id}" or "deny ${id}" after reviewing the requested action.`
      : "This action is waiting for your explicit approval and has not run.";
  }
  if (["uncertain", "already_requested"].includes(status))
    return "I could not verify whether that action completed. I have not retried it.";
  if (["failed", "expired", "denied", "blocked", "already_resolved"].includes(status) || last.error)
    return "That action did not complete. Please review the request or contact support.";
  const execution = state.result && typeof state.result === "object"
    ? state.result as Record<string, unknown> : {};
  const body = execution.body && typeof execution.body === "object"
    ? execution.body as Record<string, unknown> : {};
  const businessStatus = String(body.status || body.paymentStatus || body.subscriptionStatus || "").toLowerCase();
  if (execution.status === 202 || ["pending", "queued", "processing", "accepted", "requires_action"].includes(businessStatus))
    return "The request was accepted, but the final outcome is still pending. I cannot confirm completion yet.";
  return null;
}
