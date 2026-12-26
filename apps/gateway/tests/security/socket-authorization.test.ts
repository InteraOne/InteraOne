import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

const {
  mockConversationFindById,
  mockConversationFind,
  mockConversationFindOne,
  mockConversationUpdateOne,
  mockContactFindOne,
  mockWidgetFindById,
  mockRedisGet,
  mockRedisSet,
  mockMessageSave,
  mockAiQueueAdd,
} = vi.hoisted(() => ({
  mockConversationFindById: vi.fn(),
  mockConversationFind: vi.fn(),
  mockConversationFindOne: vi.fn(),
  mockConversationUpdateOne: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
  mockContactFindOne: vi.fn(),
  mockWidgetFindById: vi.fn(),
  mockRedisGet: vi.fn(),
  mockRedisSet: vi.fn().mockResolvedValue("OK"),
  mockMessageSave: vi.fn().mockResolvedValue(undefined),
  mockAiQueueAdd: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@shared/models", () => {
  class MockMessage {
    _id = "65f000000000000000009999";
    senderId: string;
    content: string;
    type: string;
    metadata: any;
    createdAt = new Date();
    constructor(data: any) {
      this.senderId = data.senderId;
      this.content = data.content;
      this.type = data.type;
      this.metadata = data.metadata;
    }
    save = mockMessageSave;
  }

  return {
    Conversation: {
      findById: mockConversationFindById,
      find: mockConversationFind,
      findOne: mockConversationFindOne,
      updateOne: mockConversationUpdateOne,
    },
    Widget: {
      findById: mockWidgetFindById,
    },
    Message: MockMessage,
    User: {
      findById: vi.fn(),
      findByIdAndUpdate: vi.fn(),
    },
    Membership: {
      findOne: vi.fn(),
    },
    Contact: {
      findOne: mockContactFindOne,
    },
  };
});

vi.mock("@shared/infra/redis", () => ({
  redisClient: {
    get: mockRedisGet,
    set: mockRedisSet,
  },
}));

vi.mock("@shared/infra/queue", () => ({
  aiQueue: {
    add: mockAiQueueAdd,
  },
  queueConnection: {},
}));

vi.mock("@shared/queues/email.queue", () => ({
  enqueueDomainVerificationPendingEmail: vi.fn(),
  enqueueDomainVerificationCompletedEmail: vi.fn(),
}));

vi.mock("@shared/core/logger", () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("@shared/infra/config", () => ({
  default: {
    jwt: {
      secret: "test-jwt-secret-for-socket-auth",
    },
    app: {
      env: "development",
    },
  },
}));

import {
  authorizeConversationAccess,
  gatekeeperMiddleware,
  isValidConversationId,
} from "../../src/sockets/middleware/gatekeeper";
import { authMiddleware } from "../../src/sockets/middleware/auth";
import { registerRoomHandlers } from "../../src/sockets/handlers/common";
import { handleWidgetMessage } from "../../src/sockets/handlers/widget.handler";
import { WidgetService } from "../../src/modules/widget/widget.service";

const ORG_A = "65f000000000000000000001";
const ORG_B = "65f000000000000000000002";
const CONV_A1 = "65f111111111111111111111";
const CONV_A2 = "65f222222222222222222222";
const CONV_B1 = "65f333333333333333333333";
const CONV_THREAD = "65f444444444444444444444";
const CONV_EMAIL = "65f555555555555555555555";
const WIDGET_A = "65f666666666666666666666";

const conversationDb: Record<string, any> = {
  [CONV_A1]: {
    _id: CONV_A1,
    organizationId: ORG_A,
    sessionId: "sess_visitor_1",
    status: "open",
    channel: "widget",
    metadata: { source: "widget", interactionSource: "widget" },
  },
  [CONV_A2]: {
    _id: CONV_A2,
    organizationId: ORG_A,
    sessionId: "sess_visitor_2",
    status: "open",
    channel: "widget",
    metadata: { source: "widget", interactionSource: "widget" },
  },
  [CONV_B1]: {
    _id: CONV_B1,
    organizationId: ORG_B,
    sessionId: "sess_org_b_visitor",
    status: "open",
    channel: "widget",
    metadata: { source: "widget", interactionSource: "widget" },
  },
  [CONV_THREAD]: {
    _id: CONV_THREAD,
    organizationId: ORG_A,
    sessionId: "sess_visitor_1",
    status: "open",
    channel: "threads",
    metadata: { source: "threads", interactionSource: "threads" },
  },
  [CONV_EMAIL]: {
    _id: CONV_EMAIL,
    organizationId: ORG_A,
    sessionId: "sess_visitor_1",
    status: "open",
    channel: "email",
    metadata: { source: "email", interactionSource: "email" },
  },
};

function makeFakeSocket(user: Record<string, any>) {
  const listeners = new Map<string, (...args: any[]) => any>();
  const joinedRooms: string[] = [];
  const leftRooms: string[] = [];
  const emitted: Array<{ room: string; event: string; payload: any }> = [];

  const socket: any = {
    id: "sock_1",
    data: { user },
    on: (event: string, fn: (...args: any[]) => any) => {
      listeners.set(event, fn);
    },
    join: vi.fn((room: string) => {
      joinedRooms.push(room);
    }),
    leave: vi.fn((room: string) => {
      leftRooms.push(room);
    }),
    to: vi.fn((room: string) => ({
      emit: vi.fn((event: string, payload: any) => {
        emitted.push({ room, event, payload });
      }),
    })),
  };

  return { socket, listeners, joinedRooms, leftRooms, emitted };
}

describe("WebSocket authorization regression tests", () => {
  const redisStore = new Map<string, string>();

  beforeEach(() => {
    vi.clearAllMocks();
    redisStore.clear();

    mockRedisGet.mockImplementation(async (key: string) => redisStore.get(key) ?? null);
    mockRedisSet.mockImplementation(async (key: string, value: string) => {
      redisStore.set(key, value);
      return "OK";
    });
    mockConversationFindById.mockImplementation((id: string) => ({
      select: () => ({
        lean: async () => conversationDb[id] ?? null,
      }),
    }));
  });

  describe("Root Cause 1: widget visitor session ownership & channel isolation", () => {
    it("allows a widget visitor to access their own conversation", async () => {
      const socket = {
        data: {
          user: { isWidget: true, orgId: ORG_A, sessionId: "sess_visitor_1" },
        },
      };

      const state = await authorizeConversationAccess(socket, CONV_A1);
      expect(state.conversationId).toBe(CONV_A1);
      expect(state.organizationId).toBe(ORG_A);
      expect(state.sessionId).toBe("sess_visitor_1");
      expect((socket.data as any).gateState).toBeUndefined();
    });

    it("rejects a same-org widget visitor accessing another visitor's conversation", async () => {
      const socket = {
        data: {
          user: { isWidget: true, orgId: ORG_A, sessionId: "sess_visitor_1" },
        },
      };

      await expect(authorizeConversationAccess(socket, CONV_A2)).rejects.toThrow(
        "Unauthorized conversation access",
      );
    });

    it("enforces session ownership even on Redis cache hit", async () => {
      const ownerSocket = {
        data: {
          user: { isWidget: true, orgId: ORG_A, sessionId: "sess_visitor_2" },
        },
      };
      const otherSocket = {
        data: {
          user: { isWidget: true, orgId: ORG_A, sessionId: "sess_visitor_1" },
        },
      };

      // Prime Redis cache with CONV_A2
      await authorizeConversationAccess(ownerSocket, CONV_A2);
      expect(redisStore.has(`conversation:${CONV_A2}:gate:v2`)).toBe(true);

      // Different visitor in same org must still be rejected from cache
      await expect(authorizeConversationAccess(otherSocket, CONV_A2)).rejects.toThrow(
        "Unauthorized conversation access",
      );
    });

    it("rejects widget socket missing sessionId", async () => {
      const socket = {
        data: { user: { isWidget: true, orgId: ORG_A } },
      };

      await expect(authorizeConversationAccess(socket, CONV_A1)).rejects.toThrow(
        "Unauthorized conversation access",
      );
    });

    it("blocks widget access to threads and non-widget channels even if sessionId matches", async () => {
      const socket = {
        data: {
          user: { isWidget: true, orgId: ORG_A, sessionId: "sess_visitor_1" },
        },
      };

      await expect(authorizeConversationAccess(socket, CONV_THREAD)).rejects.toThrow(
        "Conversation not found",
      );
      await expect(authorizeConversationAccess(socket, CONV_EMAIL)).rejects.toThrow(
        "Conversation not found",
      );
    });

    it("prevents same-org widget visitor from sending messages to another visitor's conversation", async () => {
      const { socket, listeners, emitted } = makeFakeSocket({
        isWidget: true,
        orgId: ORG_A,
        sessionId: "sess_visitor_1",
      });
      handleWidgetMessage({ socket, io: {} });

      const sendHandler = listeners.get("send_message")!;
      await sendHandler({
        conversationId: CONV_A2,
        content: "spoofed",
        type: "text",
      });

      expect(mockMessageSave).not.toHaveBeenCalled();
      expect(mockAiQueueAdd).not.toHaveBeenCalled();
      expect(emitted).toHaveLength(0);
    });
  });

  describe("Root Cause 2: strict conversation ID type and format validation", () => {
    it("validates only 24-hex string ObjectIds", () => {
      expect(isValidConversationId(CONV_A1)).toBe(true);
      expect(isValidConversationId([CONV_A1])).toBe(false);
      expect(isValidConversationId({ conversationId: CONV_A1 })).toBe(false);
      expect(isValidConversationId("")).toBe(false);
      expect(isValidConversationId(null)).toBe(false);
      expect(isValidConversationId(undefined)).toBe(false);
      expect(isValidConversationId("not-an-object-id")).toBe(false);
    });

    it("fails closed in gatekeeperMiddleware for non-string, array, object, or missing IDs", async () => {
      const socket = {
        data: {
          user: { isWidget: true, orgId: ORG_A, sessionId: "sess_visitor_1" },
        },
      };
      const mw = gatekeeperMiddleware(socket);

      const badPackets: Array<[string, any]> = [
        ["join_conversation", [CONV_B1]],
        ["join_conversation", { conversationId: CONV_B1 }],
        ["join_conversation", ""],
        ["join_conversation", null],
        ["join_conversation", undefined],
        ["join_conversation", "invalid-id"],
        ["send_message", CONV_A1],
        ["send_message", { conversationId: [CONV_A1], content: "hi" }],
        ["send_message", {}],
        ["typing_start", [CONV_A1]],
        ["typing_stop", null],
      ];

      for (const packet of badPackets) {
        const next = vi.fn();
        await mw(packet, next);
        expect(next).toHaveBeenCalledWith(expect.any(Error));
      }
    });
  });

  describe("Root Cause 3: stateless per-event authorization (no gateState reuse)", () => {
    it("blocks cross-company join_conversation with array payload even after a valid join", async () => {
      const { socket, listeners, joinedRooms } = makeFakeSocket({
        isWidget: true,
        orgId: ORG_A,
        sessionId: "sess_visitor_1",
      });
      const mw = gatekeeperMiddleware(socket);
      registerRoomHandlers(socket);
      const joinHandler = listeners.get("join_conversation")!;

      // Step 1: Legitimate join to own Org A conversation
      const okNext = vi.fn();
      await mw(["join_conversation", CONV_A1], okNext);
      expect(okNext).toHaveBeenCalledWith();
      await joinHandler(CONV_A1);
      expect(joinedRooms).toEqual([`conversation:${CONV_A1}`]);
      expect(socket.data.gateState).toBeUndefined();

      // Step 2: Malicious array payload targeting Org B conversation
      const blockedNext = vi.fn();
      await mw(["join_conversation", [CONV_B1]], blockedNext);
      expect(blockedNext).toHaveBeenCalledWith(expect.any(Error));

      // Even if handler were invoked directly, it must independently reject
      await joinHandler([CONV_B1]);
      await joinHandler(CONV_B1);
      expect(joinedRooms).toEqual([`conversation:${CONV_A1}`]);
    });

    it("independently authorizes typing_start and typing_stop", async () => {
      const { socket, listeners, emitted } = makeFakeSocket({
        isWidget: true,
        orgId: ORG_A,
        sessionId: "sess_visitor_1",
      });
      registerRoomHandlers(socket);

      await listeners.get("typing_start")!({ conversationId: CONV_A2 });
      await listeners.get("typing_stop")!({ conversationId: CONV_B1 });
      expect(emitted).toHaveLength(0);

      await listeners.get("typing_start")!({ conversationId: CONV_A1 });
      expect(emitted).toEqual([
        {
          room: `conversation:${CONV_A1}`,
          event: "customer_typing",
          payload: { conversationId: CONV_A1 },
        },
      ]);
    });
  });

  describe("Legitimate agent workflows", () => {
    it("allows an agent to access all conversations in their own org and blocks other orgs", async () => {
      const { socket, listeners, joinedRooms } = makeFakeSocket({
        isWidget: false,
        orgId: ORG_A,
        userId: "agent_1",
        name: "Agent One",
      });
      registerRoomHandlers(socket);
      const joinHandler = listeners.get("join_conversation")!;

      await joinHandler(CONV_A1);
      await joinHandler(CONV_A2);
      await joinHandler(CONV_THREAD);
      await joinHandler(CONV_B1);

      expect(joinedRooms).toEqual([
        `conversation:${CONV_A1}`,
        `conversation:${CONV_A2}`,
        `conversation:${CONV_THREAD}`,
      ]);
    });
  });

  describe("Signed widget session token issuance, refresh tokens, and expiration", () => {
    it("mints a signed sessionId + refreshToken and preserves sessionId only for valid unexpired widget_refresh tokens", async () => {
      mockWidgetFindById.mockResolvedValue({
        _id: WIDGET_A,
        organizationId: ORG_A,
        displayName: "Acme Support",
        verifiedDomains: [{ domain: "acme.com", status: "verified", _id: "dom1" }],
      });

      const service = new WidgetService();
      const first = await service.generateWidgetToken(WIDGET_A, "https://acme.com");
      expect(first.sessionId).toMatch(/^sess_/);
      expect(first.refreshToken).toBeTruthy();
      expect(first.expiresAt).toBeGreaterThan(Date.now());

      const decodedFirst = jwt.verify(
        first.token,
        "test-jwt-secret-for-socket-auth",
      ) as any;
      expect(decodedFirst.sessionId).toBe(first.sessionId);

      // Valid widget_refresh token preserves sessionId
      const refreshed = await service.generateWidgetToken(
        WIDGET_A,
        "https://acme.com",
        undefined,
        first.refreshToken,
      );
      expect(refreshed.sessionId).toBe(first.sessionId);

      // Passing an access token (even valid) or an expired refresh token must NOT preserve sessionId
      const fromAccessToken = await service.generateWidgetToken(
        WIDGET_A,
        "https://acme.com",
        undefined,
        first.token,
      );
      expect(fromAccessToken.sessionId).not.toBe(first.sessionId);

      const expiredRefresh = jwt.sign(
        {
          InteraOnePublicKey: WIDGET_A,
          organizationId: ORG_A,
          sessionId: first.sessionId,
          origin: "acme.com",
          type: "widget_refresh",
        },
        "test-jwt-secret-for-socket-auth",
        { expiresIn: -10 },
      );
      const fromExpiredRefresh = await service.generateWidgetToken(
        WIDGET_A,
        "https://acme.com",
        undefined,
        expiredRefresh,
      );
      expect(fromExpiredRefresh.sessionId).not.toBe(first.sessionId);

      // Wrong-org refresh token must mint a fresh sessionId
      const wrongOrgRefresh = jwt.sign(
        {
          InteraOnePublicKey: WIDGET_A,
          organizationId: ORG_B,
          sessionId: "sess_hijack_attempt",
          origin: "acme.com",
          type: "widget_refresh",
        },
        "test-jwt-secret-for-socket-auth",
        { expiresIn: "7d" },
      );
      const isolated = await service.generateWidgetToken(
        WIDGET_A,
        "https://acme.com",
        undefined,
        wrongOrgRefresh,
      );
      expect(isolated.sessionId).not.toBe("sess_hijack_attempt");
      expect(isolated.sessionId).toMatch(/^sess_/);
    });

    it("rejects widget_session JWT without sessionId in socket authMiddleware", async () => {
      const legacyToken = jwt.sign(
        {
          type: "widget_session",
          organizationId: ORG_A,
          origin: "acme.com",
          originBound: true,
        },
        "test-jwt-secret-for-socket-auth",
        { expiresIn: "1h" },
      );

      const socket: any = {
        id: "sock_legacy",
        handshake: { auth: { token: legacyToken, origin: "https://acme.com" } },
        data: {},
      };
      const next = vi.fn();
      await authMiddleware(socket, next);
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Authentication error: Missing widget session ID",
        }),
      );
    });

    it("attaches signed sessionId and sessionExpiresAt to socket.data.user in socket authMiddleware", async () => {
      const validToken = jwt.sign(
        {
          type: "widget_session",
          organizationId: ORG_A,
          sessionId: "sess_signed_999",
          origin: "acme.com",
          originBound: true,
        },
        "test-jwt-secret-for-socket-auth",
        { expiresIn: "1h" },
      );

      const socket: any = {
        id: "sock_valid",
        handshake: { auth: { token: validToken, origin: "https://acme.com" } },
        data: {},
      };
      const next = vi.fn();
      await authMiddleware(socket, next);
      expect(next).toHaveBeenCalledWith();
      expect(socket.data.user).toMatchObject({
        isWidget: true,
        orgId: ORG_A,
        sessionId: "sess_signed_999",
      });
      expect(socket.data.user.sessionExpiresAt).toBeGreaterThan(Date.now());
    });

    it("rejects events on active sockets whose session has expired", async () => {
      const socket = {
        data: {
          user: {
            isWidget: true,
            orgId: ORG_A,
            sessionId: "sess_visitor_1",
            sessionExpiresAt: Date.now() - 1000,
          },
        },
      };

      await expect(authorizeConversationAccess(socket, CONV_A1)).rejects.toThrow(
        "Authentication error: Session expired",
      );
    });

    it("performs at most one Redis lookup per socket event (no redundant checks)", async () => {
      const { socket, listeners } = makeFakeSocket({
        isWidget: true,
        orgId: ORG_A,
        sessionId: "sess_visitor_1",
      });
      registerRoomHandlers(socket);

      // Prime cache
      await listeners.get("join_conversation")!(CONV_A1);
      mockRedisGet.mockClear();
      mockConversationFindById.mockClear();

      // Second event should hit Redis exactly once and DB zero times
      await listeners.get("join_conversation")!(CONV_A1);
      expect(mockRedisGet).toHaveBeenCalledTimes(1);
      expect(mockConversationFindById).not.toHaveBeenCalled();
    });

    it("scopes HTTP widget conversation history strictly to sessionId without unverified email/phone Contact lookup", async () => {
      mockConversationFind.mockReturnValue({
        select: () => ({
          populate: () => ({
            sort: () => ({
              limit: () => ({
                lean: async () => [],
              }),
            }),
          }),
        }),
      });
      mockConversationFindOne.mockResolvedValue(null);

      const service = new WidgetService();
      await service.getWidgetConversations(ORG_A, "sess_visitor_1");
      expect(mockContactFindOne).not.toHaveBeenCalled();
      expect(mockConversationFind).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: ORG_A,
          sessionId: "sess_visitor_1",
        }),
      );
      expect(mockConversationFind.mock.calls[0][0]).not.toHaveProperty("$or");

      await expect(
        service.getConversationMessages(ORG_A, CONV_A2, "sess_visitor_1"),
      ).rejects.toThrow("Conversation not found");
      expect(mockContactFindOne).not.toHaveBeenCalled();
      expect(mockConversationFindOne).toHaveBeenCalledWith(
        expect.objectContaining({
          _id: CONV_A2,
          organizationId: ORG_A,
          sessionId: "sess_visitor_1",
        }),
      );
      expect(mockConversationFindOne.mock.calls[0][0]).not.toHaveProperty("$or");
    });
  });
});
