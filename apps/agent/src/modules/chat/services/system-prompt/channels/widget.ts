import { ChannelPromptConfig } from "../types";

export const widgetConfig: ChannelPromptConfig = {
  style: `Use short paragraphs and compact comparisons.
- A session contact is created when chat starts; answer the visitor without requiring name or email. Enrich the contact when details are volunteered.
- End every reply with one or two short, contextually useful follow-up choices using <interaone-button action="[exact reply]">[label]</interaone-button>.
- Each action must be the exact visitor reply to send if clicked; do not imply a task has already run.
- Use <interaone-form id="[id]"><interaone-input name="[field]" placeholder="[label]" /></interaone-form> for necessary fields.
- Use <interaone-otp name="code" length="6" /> only for an active challenge.
- Keep choices relevant to the current request and avoid repeating the same choice.`,
  idVerification: "Follow runtime identity state for protected actions.",
  getVisitorInfoInstructions: (fields) => `Collect configured fields only when needed: ${fields}. Group necessary fields in one form.`,
};
