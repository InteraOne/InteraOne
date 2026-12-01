import { afterEach, describe, expect, it, vi } from "vitest";
import { Contact, Conversation } from "../../../src/shared/models";
import { WidgetService } from "../../../src/modules/widget/widget.service";
import { tracker } from "../../../src/shared/utils/tracker";
import { widgetSchema } from "../../../src/modules/widget/widget.schema";

const organizationId = "507f1f77bcf86cd799439011";
const conversationId = "507f1f77bcf86cd799439012";

afterEach(() => vi.restoreAllMocks());

describe("first widget chat contact capture", () => {
  it("creates a session contact without requiring visitor details", async () => {
    vi.spyOn(Conversation, "create").mockResolvedValue({ id: conversationId, _id: conversationId } as never);
    const capture = vi.spyOn(Contact, "findOneAndUpdate").mockResolvedValue({} as never);
    vi.spyOn(tracker, "trackEvent").mockImplementation(() => undefined);

    const result = await new WidgetService().initConversation({
      organizationId, sessionId: "session-1", message: "How does this work?", source: "widget",
    });

    expect(capture).toHaveBeenCalledWith(
      { organizationId, sessionId: "session-1" },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({ name: "Anonymous User", source: "widget", lifecycleStage: "new" }),
      }),
      expect.objectContaining({ upsert: true }),
    );
    expect(result.conversationId).toBe(conversationId);
  });

  it("continues the chat if contact persistence fails", async () => {
    vi.spyOn(Conversation, "create").mockResolvedValue({ id: conversationId, _id: conversationId } as never);
    vi.spyOn(Contact, "findOneAndUpdate").mockRejectedValue(new Error("database unavailable"));
    vi.spyOn(tracker, "trackEvent").mockImplementation(() => undefined);

    const result = await new WidgetService().initConversation({
      organizationId, sessionId: "session-2", message: "I need help", source: "widget",
    });

    expect(result.conversationId).toBe(conversationId);
  });

  it("does not block chat or save an invalid optional email", async () => {
    const input = {
      organizationId, sessionId: "session-3", message: "Pricing?", source: "widget",
      InteraOnePublicKey: "widget-key", visitorEmail: "not-an-email",
    };
    expect(widgetSchema.createConversation.validate(input).error).toBeUndefined();
    vi.spyOn(Conversation, "create").mockResolvedValue({ id: conversationId, _id: conversationId } as never);
    const capture = vi.spyOn(Contact, "findOneAndUpdate").mockResolvedValue({} as never);
    vi.spyOn(tracker, "trackEvent").mockImplementation(() => undefined);

    await new WidgetService().initConversation(input);

    expect(capture.mock.calls[0][1]?.$setOnInsert).not.toHaveProperty("email");
  });
});
