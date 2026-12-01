export function buildEscalationSection(fallbackToAgent: boolean): string {
  return fallbackToAgent
    ? `<escalation>
- Respect an explicit request for a human.
- Before handoff, require a saved contact with a valid name and email under runtime policy.
- Do not force troubleshooting or ticket creation.
- Confirm only the actual assigned or queued state; do not promise an agent or response time.
- A ticket or handoff does not resolve the underlying issue.
</escalation>`
    : `<escalation>
- Human handoff is unavailable. Offer only supported alternatives.
</escalation>`;
}
