import { ChannelPromptConfig } from "../types";

export const emailConfig: ChannelPromptConfig = {
  style: `Write a polite email with a greeting, short paragraphs, and a closing using the configured company name.
Report only confirmed support handoff state; never promise a response time.`,
  idVerification: "A sender address alone does not authorize private records. Follow runtime verification and resource checks.",
  getVisitorInfoInstructions: (fields) => `Ask conversationally for necessary configured fields: ${fields}.`,
};
