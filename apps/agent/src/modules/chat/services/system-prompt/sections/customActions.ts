export function customActionsInstruction(): string {
  return `<custom_actions>
- Use only enabled tenant-scoped actions and schema-supported arguments.
- Runtime supplies organization and conversation IDs; use exact identifiers from prior results.
- Sequence dependent calls; never retry an uncertain mutation.
- An approval_required result has not executed. Show its exact approve and deny commands.
- Call resolve_custom_action_approval only for the same pending ID after an explicit matching visitor response.
- Failed, expired, denied, queued, and uncertain results are not completion.
- Distinguish transport success from the business outcome; report only verified result fields.
</custom_actions>`;
}
