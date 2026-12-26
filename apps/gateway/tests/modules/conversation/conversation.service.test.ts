import { afterEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

vi.mock("@shared/infra/queue", () => ({
  assistQueue: { add: vi.fn() },
  queueConnection: {},
}));

vi.mock("@shared/core/logger", () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("@sockets/services/socket.service", () => ({
  socketService: {
    emitToConversation: vi.fn(),
    emitToOrg: vi.fn(),
  },
}));

import { Conversation, Message, Contact, Ticket } from "@shared/models";
import { ConversationService } from "@modules/conversation/conversation.service";

afterEach(() => vi.restoreAllMocks());

describe("ConversationService batched queries", () => {
  it("fetches recent conversations without N+1 per-conversation queries", async () => {
    const orgId = new Types.ObjectId().toString();
    const conv1Id = new Types.ObjectId();
    const conv2Id = new Types.ObjectId();
    const ticketId = new Types.ObjectId();
    const now = new Date("2026-01-01T12:00:00.000Z");

    const convQuery = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        {
          _id: conv1Id,
          subject: "Billing issue",
          sessionId: "sess-1",
          channel: "widget",
          status: "open",
          updatedAt: now,
        },
        {
          _id: conv2Id,
          subject: "Login issue",
          sessionId: "sess-2",
          channel: "email_channel",
          status: "open",
          updatedAt: now,
        },
      ]),
    };

    vi.spyOn(Conversation, "find").mockReturnValue(convQuery as never);
    const msgAgg = vi.spyOn(Message, "aggregate").mockResolvedValue([
      { _id: conv1Id, content: "Latest message 1" },
      { _id: conv2Id, content: "Latest message 2" },
    ] as never);
    const contactFind = vi.spyOn(Contact, "find").mockReturnValue({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([{ sessionId: "sess-1", name: "Alice" }]),
    } as never);
    const ticketFind = vi.spyOn(Ticket, "find").mockReturnValue({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        { _id: ticketId, conversationId: conv1Id, ticketNumber: "TKT-1" },
      ]),
    } as never);

    const results = await new ConversationService().getRecentConversations("user-1", orgId);

    // Batched: 1 query each instead of 1 per conversation
    expect(msgAgg).toHaveBeenCalledTimes(1);
    expect(contactFind).toHaveBeenCalledTimes(1);
    expect(ticketFind).toHaveBeenCalledTimes(1);

    expect(results).toEqual([
      {
        _id: conv1Id.toString(),
        subject: "Billing issue",
        visitorName: "Alice",
        channel: "widget",
        lastMessage: "Latest message 1",
        openedAt: now.getTime(),
        status: "open",
        ticketId: ticketId.toString(),
        ticketNumber: "TKT-1",
      },
      {
        _id: conv2Id.toString(),
        subject: "Login issue",
        visitorName: "Anonymous User",
        channel: "email_channel",
        lastMessage: "Latest message 2",
        openedAt: now.getTime(),
        status: "open",
        ticketId: undefined,
        ticketNumber: undefined,
      },
    ]);
  });
});

describe("ConversationService.getConversations list filters", () => {
  function mockFind() {
    const query = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([]),
    };
    const find = vi.spyOn(Conversation, "find").mockReturnValue(query as never);
    vi.spyOn(Message, "aggregate").mockResolvedValue([] as never);
    return find;
  }

  function firstFilter(find: ReturnType<typeof mockFind>) {
    const [args] = find.mock.calls as unknown as [Record<string, unknown>][];
    return args![0];
  }

  it("aiHandled lists unassigned conversations outside the human queue", async () => {
    const find = mockFind();
    const orgId = new Types.ObjectId().toString();

    await new ConversationService().getConversations(orgId, {
      aiHandled: true,
      status: "open",
    });

    const filter = firstFilter(find);
    expect(filter.assignedTo).toBeNull();
    expect(filter.$or).toBeUndefined();
    expect(filter.$nor).toEqual([
      { channel: "threads" },
      { "metadata.escalatedAt": { $ne: null } },
      { "metadata.pendingEscalation": true },
    ]);
    expect(filter.status).toBe("open");
  });

  it("unassigned still lists only the human queue", async () => {
    const find = mockFind();
    const orgId = new Types.ObjectId().toString();

    await new ConversationService().getConversations(orgId, {
      assignedTo: null,
    });

    const filter = firstFilter(find);
    expect(filter.assignedTo).toBeNull();
    expect(filter.$nor).toBeUndefined();
    expect(filter.$or).toHaveLength(3);
  });
});
