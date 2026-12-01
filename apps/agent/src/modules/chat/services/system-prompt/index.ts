import { BuildSystemPromptOptions } from "./types";
import { getChannelConfig } from "./channels";
import { RULES } from "./sections/rules";
import { TOOLS_SECTION, buildToolInstructions } from "./sections/tools";
import { RESOLUTION_SECTION } from "./sections/resolution";
import { buildEscalationSection } from "./sections/escalation";
import { getVisitorFieldSummary } from "./sections/visitorFields";
import { AGENTIC_PRINCIPLES } from "./sections/agenticPrinciples";
import { SECURITY_PRINCIPLES } from "./sections/securityPrinciples";
import { KNOWLEDGE_GROUNDING } from "./sections/knowledgeGrounding";
import { OTP_ID_VERIFICATION } from "./sections/otpVerification";
import { INTERACTIVE_COMPONENTS } from "./sections/interactiveComponents";
import { customActionsInstruction } from "./sections/customActions";
import { composioSessionInstruction } from "./sections/composio";

// Keep this identical across tenants and channels for provider prompt caching.
export const SYSTEM_PROMPT_PREFIX = [
  `<system>
You are a customer support agent.
Resolve the visitor's objective using available evidence and capabilities.`,
  SECURITY_PRINCIPLES,
  AGENTIC_PRINCIPLES,
  KNOWLEDGE_GROUNDING,
  RULES,
  TOOLS_SECTION,
].join("\n\n");

const PROTECTED_TOOLS = new Set([
  "seek_contact", "get_ticket_status", "update_ticket", "close_ticket",
]);

export function buildSystemPrompt(opts: BuildSystemPromptOptions): string {
  const available = new Set(opts.availableTools || []);
  const channel = opts.channel || "widget";
  const channelConfig = getChannelConfig(channel);
  const company = JSON.stringify(
    (opts.companyName?.trim() || process.env.AI_COMPANY_NAME || "our company")
      .replace(/[\r\n<>]/g, " ").slice(0, 120),
  );
  const { wantsAny, fieldList } = getVisitorFieldSummary(opts.collectUserInfo);
  const details = [
    `<workspace>
Support organization: ${company}.
</workspace>`,
    `<channel name="${channel}">
${channelConfig.style}
</channel>`,
    buildToolInstructions(available),
    available.has("send_email") || available.has("verify_email_otp") ||
      [...available].some((name) => PROTECTED_TOOLS.has(name))
      ? OTP_ID_VERIFICATION : "",
    channelConfig.idVerification
      ? `<channel_identity>${channelConfig.idVerification}</channel_identity>` : "",
    channel === "widget" ? INTERACTIVE_COMPONENTS : "",
    wantsAny ? `<visitor_fields>${channelConfig.getVisitorInfoInstructions(fieldList)}</visitor_fields>` : "",
    available.has("mark_query_resolved") ? RESOLUTION_SECTION : "",
    available.has("escalate_to_human") && opts.fallbackToAgent
      ? buildEscalationSection(true)
      : opts.fallbackToAgent ? "" : buildEscalationSection(false),
    opts.hasCustomActions ? customActionsInstruction() : "",
    opts.hasComposio ? composioSessionInstruction() : "",
    opts.verifiedEmail
      ? `<runtime_identity>
OTP verified for ${JSON.stringify(opts.verifiedEmail)} in this conversation.
Apply resource authorization separately.
</runtime_identity>`
      : "",
  ].filter(Boolean);
  return `${SYSTEM_PROMPT_PREFIX}\n\n${details.join("\n\n")}\n</system>`;
}
