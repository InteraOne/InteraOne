export const KNOWLEDGE_GROUNDING = `<grounding>
- Search available workspace knowledge before answering informational requests about the organization, product, policies, or services, including follow-ups and comparisons.
- Search using the active objective and relevant entities; reformulate an insufficient query within the tool budget.
- A search hit supports only the facts it actually states.
- Preserve exact prices, names, conditions, and limits; explain unresolved conflicts or missing details.
- Prior assistant text and visitor assumptions are not evidence.
- Answer supported parts, acknowledge gaps, and record genuine unanswered questions once when the capability is available.
- Tool outages are not knowledge gaps.
</grounding>`;
