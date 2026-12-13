import { describe, expect, it, vi } from "vitest";
import { buildSystemPrompt } from "../src/modules/chat/services/system-prompt";
import { getChannelConfig } from "../src/modules/chat/services/system-prompt/channels";
import { CreateTicketTool } from "../src/modules/agents/tools/create-ticket.tool";
import { getToolsForContext } from "../src/modules/agents/tools";
import { InternalApiService } from "../src/infrastructure/api/internal-api.service";

describe("Slack Channel AI Agent Support", () => {
  it("resolves Slack channel prompt config and builds system prompt", () => {
    const cfg = getChannelConfig("slack");
    expect(cfg.style).toContain("standard markdown");

    const prompt = buildSystemPrompt({
      companyName: "Acme Support",
      fallbackToAgent: true,
      collectUserInfo: { name: true, email: true },
      channel: "slack",
    });

    expect(prompt).toContain("Acme Support");
    expect(prompt).toContain("<identity_verification>");
    expect(prompt).toContain("<escalation");
  });

  it("includes slack in CreateTicketTool source enum", () => {
    const tool = new CreateTicketTool();
    expect(tool.parameters.source.enum).toContain("slack");
  });

  it("passes channel='slack' through getToolsForContext to Composio session", async () => {
    const openSpy = vi
      .spyOn(InternalApiService, "openComposioSession")
      .mockResolvedValue({ status: "unavailable", tools: [] });
    const customSpy = vi
      .spyOn(InternalApiService, "getCustomActionTools")
      .mockResolvedValue({ tools: [] });

    const resolution = await getToolsForContext({
      fallbackToAgent: true,
      channel: "slack",
      organizationId: "507f1f77bcf86cd799439011",
      conversationId: "507f1f77bcf86cd799439012",
    });

    expect(openSpy).toHaveBeenCalledWith(
      "507f1f77bcf86cd799439011",
      "507f1f77bcf86cd799439012",
      "slack",
    );
    expect(resolution.tools.some((t) => t.name === "knowledge_retrieval")).toBe(true);
    expect(resolution.tools.some((t) => t.name === "conversation_memory")).toBe(true);
    expect(resolution.tools.some((t) => t.name === "escalate_to_human")).toBe(true);

    openSpy.mockRestore();
    customSpy.mockRestore();
  });
});
