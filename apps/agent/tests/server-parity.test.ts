import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InternalApiService } from "../src/infrastructure/api/internal-api.service";
import { buildSystemPrompt } from "../src/modules/chat/services/system-prompt";
import { getToolsForContext } from "../src/modules/agents/tools";

describe("deployed agent parity", () => {
  afterEach(() => vi.restoreAllMocks());
  it("renders the deployed default widget prompt", () => {
    const prompt = buildSystemPrompt({ fallbackToAgent: true, channel: "widget" });
    const hash = createHash("sha256").update(prompt).digest("hex");
    expect(hash).toBe("269870e3c11ca9a75b7f37738d66c686ab73c45b2e7783f7c8d8e1cc0c3078e8");
  });

  it("preserves the deployed built-in registry alongside integrations", async () => {
    const widget = await getToolsForContext({ fallbackToAgent: true, channel: "widget" });
    expect(widget.tools.map((tool) => tool.name)).toEqual([
      "rewrite_and_think",
      "web_crawl",
      "update_contact_profile",
      "mark_query_resolved",
      "faq_retrieval",
      "knowledge_retrieval",
      "conversation_memory",
      "send_email",
      "verify_email_otp",
      "create_ticket",
      "update_ticket",
      "get_ticket_status",
      "close_ticket",
      "escalate_to_human",
      "seek_contact",
      "save_unanswered_question",
    ]);

    const email = await getToolsForContext({ fallbackToAgent: false, channel: "email" });
    expect(email.tools.map((tool) => tool.name)).not.toContain("escalate_to_human");
  });

  it("exposes Composio and custom actions together when the gateway provides them", async () => {
    vi.spyOn(InternalApiService, "openComposioSession").mockResolvedValue({
      status: "ready",
      sessionId: "session-1",
      tools: [{ name: "COMPOSIO_SEARCH_TOOLS", description: "Discover apps", inputSchema: { type: "object", properties: {} } }],
    });
    vi.spyOn(InternalApiService, "getCustomActionTools").mockResolvedValue({
      status: "ready",
      tools: [{ name: "custom_lookup", description: "Lookup", inputSchema: { type: "object", properties: {} } }],
    });

    const resolution = await getToolsForContext({
      fallbackToAgent: true,
      channel: "widget",
      organizationId: "org-1",
      conversationId: "conversation-1",
    });
    expect(resolution.tools.filter((tool) => tool.source === "composio").map((tool) => tool.name)).toEqual(["COMPOSIO_SEARCH_TOOLS"]);
    expect(resolution.tools.filter((tool) => tool.source === "custom_action").map((tool) => tool.name)).toEqual(["custom_lookup"]);
    expect(resolution.tools.some((tool) => tool.name === "knowledge_retrieval")).toBe(true);
  });
});
