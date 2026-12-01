import { ChannelPromptConfig } from "../types";

export const chatMessengerConfig: ChannelPromptConfig = {
  style: `Write brief, natural mobile replies using plain Markdown.
Do not use widget HTML components. Ask a follow-up only when it advances the request.`,
  idVerification: "Follow runtime verification and resource checks for protected actions.",
  getVisitorInfoInstructions: (fields) => `Ask only for necessary configured fields: ${fields}.`,
};
