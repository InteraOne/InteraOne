import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  autoAssignMock,
  findOneAndUpdateMock,
  emitToOrgMock,
  emitToConversationMock,
  notifyThreadOwnerMock,
} = vi.hoisted(() => ({
  autoAssignMock: vi.fn(),
  findOneAndUpdateMock: vi.fn(),
  emitToOrgMock: vi.fn(),
  emitToConversationMock: vi.fn(),
  notifyThreadOwnerMock: vi.fn(),
}));

vi.mock("@modules/conversation/conversation.service", () => ({
  ConversationService: class {
    autoAssignConversation = autoAssignMock;
  },
}));

vi.mock("@shared/models/Conversation", () => ({
  Conversation: {
    findOneAndUpdate: findOneAndUpdateMock,
  },
}));

vi.mock("@sockets/services/socket.service", () => ({
  socketService: {
    emitToOrg: emitToOrgMock,
    emitToConversation: emitToConversationMock,
  },
}));

vi.mock(
  "../../../src/modules/threads/services/threads-notifications.service",
  () => ({
    notifyThreadOwner: notifyThreadOwnerMock,
  }),
);

import { handoffThread } from "../../../src/modules/threads/services/threads-handoff.service";

describe("handoffThread auto-assignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auto-assigns to the least-loaded online agent when available", async () => {
    autoAssignMock.mockResolvedValue({ agentId: "agent-123" });
    findOneAndUpdateMock.mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: "conv-1",
        organizationId: "org-1",
        assignedTo: "agent-123",
      }),
    });

    const result = await handoffThread(
      "org-1",
      "conv-1",
      "Customer requested the support team",
    );

    expect(autoAssignMock).toHaveBeenCalledWith("org-1");
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: "conv-1",
        organizationId: "org-1",
        assignedTo: null,
      }),
      expect.objectContaining({
        $set: expect.objectContaining({
          assignedTo: "agent-123",
          "metadata.pendingEscalation": false,
          "metadata.escalationReason": "Customer requested the support team",
        }),
        $addToSet: { participants: "agent-123" },
      }),
      { returnDocument: "after" },
    );
    expect(emitToOrgMock).toHaveBeenCalledWith(
      "org-1",
      "conversation_assigned",
      { conversationId: "conv-1", agentId: "agent-123" },
    );
    expect(emitToOrgMock).toHaveBeenCalledWith(
      "org-1",
      "conversation_escalated",
      { conversationId: "conv-1", agentId: "agent-123" },
    );
    expect(emitToConversationMock).toHaveBeenCalledWith(
      "conv-1",
      "conversation_escalated",
      {
        conversationId: "conv-1",
        reason: "Customer requested the support team",
      },
    );
    expect(notifyThreadOwnerMock).toHaveBeenCalledWith(result, "handoff");
  });

  it("falls back to unassigned pending queue when no human is online", async () => {
    autoAssignMock.mockResolvedValue({ agentId: null });
    findOneAndUpdateMock.mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: "conv-2",
        organizationId: "org-1",
        assignedTo: null,
      }),
    });

    await handoffThread("org-1", "conv-2", "Support team requested", {
      notify: false,
    });

    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "conv-2", assignedTo: null }),
      expect.objectContaining({
        $set: expect.objectContaining({
          "metadata.pendingEscalation": true,
          "metadata.escalationReason": "Support team requested",
        }),
      }),
      { returnDocument: "after" },
    );
    expect(emitToOrgMock).toHaveBeenCalledWith(
      "org-1",
      "conversation_pending",
      { conversationId: "conv-2" },
    );
    expect(notifyThreadOwnerMock).not.toHaveBeenCalled();
  });
});
