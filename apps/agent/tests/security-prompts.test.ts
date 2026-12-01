import { describe, expect, it } from "vitest";
import { buildSystemPrompt, SYSTEM_PROMPT_PREFIX } from "../src/modules/chat/services/system-prompt";
import { customActionsInstruction } from "../src/modules/chat/services/system-prompt/sections/customActions";
import { customActionOutcomeNotice } from "../src/modules/chat/pipelines/action-outcome";
import { sanitizeAgentDestinations } from "../src/modules/chat/pipelines/response-destinations";

describe("agent security prompt", () => {
  it("keeps authority and grounding instructions above channel behavior", () => {
    const prompt = buildSystemPrompt({ fallbackToAgent: true, channel: "widget" });
    expect(prompt.indexOf("<security>")).toBeLessThan(prompt.indexOf("<channel name="));
    expect(prompt).toContain("<grounding>");
    expect(prompt).toContain("<widget_components>");
    expect(prompt).toContain("End every reply with one or two short, contextually useful follow-up choices");
    expect(prompt).not.toContain("The ticket is the resolution");
  });

  it("keeps a cacheable prefix and includes only enabled tool policies", () => {
    const widget = buildSystemPrompt({
      fallbackToAgent: true, channel: "widget", companyName: "Acme",
      availableTools: ["knowledge_retrieval", "create_ticket"],
    });
    const email = buildSystemPrompt({ fallbackToAgent: false, channel: "email", companyName: "Beta" });
    expect(widget.startsWith(SYSTEM_PROMPT_PREFIX)).toBe(true);
    expect(email.startsWith(SYSTEM_PROMPT_PREFIX)).toBe(true);
    expect(widget).toContain("Create a ticket only");
    expect(email).not.toContain("Create a ticket only");
    expect(email).not.toContain("<widget_components>");
    expect(widget).not.toContain("<connected_apps>");
    expect(buildSystemPrompt({ fallbackToAgent: true, hasComposio: true })).toContain("<connected_apps>");
    const protectedEmail = buildSystemPrompt({
      fallbackToAgent: true, channel: "email",
      availableTools: ["send_email", "verify_email_otp", "get_ticket_status"],
    });
    expect(protectedEmail).toContain("<identity>");
    expect(protectedEmail).toContain("resource ownership");
  });

  it("retains the exact custom action approval protocol", () => {
    expect(customActionsInstruction()).toContain("resolve_custom_action_approval");
    expect(customActionsInstruction()).toContain("exact approve and deny commands");
  });

  it("does not describe pending operations as completed", () => {
    const names = new Set(["custom_checkout"]);
    expect(customActionOutcomeNotice([{
      toolName: "custom_checkout",
      result: { status: "succeeded", result: { status: 202, body: { status: "pending" } } },
    }], names)).toContain("pending");
    expect(customActionOutcomeNotice([{
      toolName: "custom_checkout",
      result: { status: "approval_required", approvalId: "abc" },
    }], names)).toContain("approve abc");
  });

  it("removes unverified or private navigation destinations", async () => {
    const answer = "[Pay now](https://10.0.0.1/pay) or [View reference](https://8.8.8.8/info)";
    const sanitized = await sanitizeAgentDestinations(
      answer,
      "Show https://8.8.8.8/info",
      [],
      [],
    );
    expect(sanitized).toContain("Pay now");
    expect(sanitized).not.toContain("10.0.0.1");
    expect(sanitized).toContain("[View reference](https://8.8.8.8/info)");
  });
});
