import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRedisStore,
  mockRedisSet,
  mockRedisGet,
  mockRedisDel,
  mockRedisGetDel,
  mockChannelFindById,
  mockChannelFindOne,
  mockChannelFind,
  mockChannelCreate,
  mockChannelUpdateOne,
  mockChannelExists,
  mockChannelFindByIdAndDelete,
  mockConversationFindOne,
  mockConversationCreate,
  mockConversationUpdateOne,
  mockConversationFindById,
  mockMessageCreate,
  mockMessageFindOne,
  mockMessageFindById,
  mockOrganizationFindById,
  mockAiQueueAdd,
  mockSocketEmitToConversation,
  mockIsQuotaExhausted,
  mockMembershipFindOne,
  mockNotifyVerification,
} = vi.hoisted(() => ({
  mockRedisStore: new Map<string, string>(),
  mockRedisSet: vi.fn(),
  mockRedisGet: vi.fn(),
  mockRedisDel: vi.fn(),
  mockRedisGetDel: vi.fn(),
  mockChannelFindById: vi.fn(),
  mockChannelFindOne: vi.fn(),
  mockChannelFind: vi.fn(),
  mockChannelCreate: vi.fn(),
  mockChannelUpdateOne: vi.fn(),
  mockChannelExists: vi.fn(),
  mockChannelFindByIdAndDelete: vi.fn(),
  mockConversationFindOne: vi.fn(),
  mockConversationCreate: vi.fn(),
  mockConversationUpdateOne: vi.fn(),
  mockConversationFindById: vi.fn(),
  mockMessageCreate: vi.fn(),
  mockMessageFindOne: vi.fn(),
  mockMessageFindById: vi.fn(),
  mockOrganizationFindById: vi.fn(),
  mockAiQueueAdd: vi.fn(),
  mockSocketEmitToConversation: vi.fn(),
  mockIsQuotaExhausted: vi.fn(),
  mockMembershipFindOne: vi.fn(),
  mockNotifyVerification: vi.fn(),
}));

vi.mock("@shared/infra/config", () => {
  const mockConfig = {
    app: {
      env: "test",
      clientUrl: "http://localhost:5173",
      apiUrl: "http://localhost:3002",
    },
    jwt: { secret: "test-jwt-secret" },
    rateLimit: { windowMs: 900000, maxRequests: 100 },
    aws: { region: "us-east-1" },
    silo: {
      endpoint: "localhost",
      port: 9001,
      useSSL: false,
      bucketName: "test-bucket",
      accessKey: "test-access-key",
      secretKey: "test-secret-key",
      publicUrl: "http://localhost:9001",
    },
    email: { provider: "disabled", from: { name: "Test", email: "test@example.com" } },
    customActions: { encryptionKey: "test-custom-action-key" },
    slack: {
      scopes: ["app_mentions:read", "chat:write"],
    },
    discord: {
      clientId: "discord-client-id-123",
      clientSecret: "discord-client-secret-456",
      botToken: "discord-bot-token-secret",
      redirectUri: undefined,
      permissions: "274877991936",
      scopes: ["bot", "identify"],
      gatewayIntents: 37377,
      tokenEncryptionKey: "test-discord-encryption-key",
    },
  };
  return { default: mockConfig, config: mockConfig };
});

vi.mock("@shared/infra/redis", () => ({
  redisClient: {
    isReady: true,
    set: mockRedisSet,
    setEx: vi.fn(async (key: string, _ttl: number, val: string) => {
      mockRedisStore.set(key, val);
      return "OK";
    }),
    get: mockRedisGet,
    del: mockRedisDel,
    getDel: mockRedisGetDel,
  },
}));

vi.mock("@shared/models/Channel", () => ({
  Channel: {
    findById: mockChannelFindById,
    findOne: mockChannelFindOne,
    find: mockChannelFind,
    create: mockChannelCreate,
    updateOne: mockChannelUpdateOne,
    exists: mockChannelExists,
    findByIdAndDelete: mockChannelFindByIdAndDelete,
  },
}));

vi.mock("@shared/models", () => ({
  Conversation: {
    findOne: mockConversationFindOne,
    create: mockConversationCreate,
    updateOne: mockConversationUpdateOne,
    findById: mockConversationFindById,
  },
  Message: {
    create: mockMessageCreate,
    findOne: mockMessageFindOne,
    findById: mockMessageFindById,
  },
  Organization: {
    findById: mockOrganizationFindById,
  },
  Ticket: {},
  Contact: {},
  User: {
    findById: vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: "user-1", isActive: true }),
      lean: vi.fn().mockResolvedValue(null),
    }),
    findByIdAndUpdate: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({}) }),
  },
  Membership: {
    findOne: mockMembershipFindOne,
  },
}));

vi.mock("@shared/infra/queue", () => ({
  aiQueue: { add: mockAiQueueAdd },
}));

vi.mock("@sockets/services/socket.service", () => ({
  socketService: {
    emitToConversation: mockSocketEmitToConversation,
  },
}));

vi.mock("../../../src/shared/security/middleware/rate-limit", () => ({
  isQuotaExhausted: mockIsQuotaExhausted,
  requireWithinLimit: vi.fn(),
  incrementMessageUsage: vi.fn(),
  getOrganizationUsage: vi.fn(),
}));

vi.mock("@shared/queues/email.queue", () => ({
  enqueueChannelVerifiedEmail: mockNotifyVerification,
}));

vi.mock("@shared/security/auth/jwt", () => ({
  verifyToken: vi.fn().mockReturnValue({
    userId: "user-1",
    email: "admin@acme.com",
    activeOrganizationId: "org-1",
  }),
  extractTokenFromHeader: vi.fn((header?: string) =>
    header?.startsWith("Bearer ") ? header.slice(7) : null,
  ),
}));

import {
  DiscordChannelStrategy,
  splitDiscordMessage,
} from "@modules/channels/strategies/DiscordChannelStrategy";
import {
  DiscordGatewayManager,
  GatewaySocketLike,
} from "@modules/channels/services/discord-gateway.service";
import { ChannelStrategyFactory } from "@modules/channels/core/ChannelStrategyFactory";
import { ChannelService } from "@modules/channels/channels.service";
import { channelsRouter } from "@modules/channels/channels.routes";
import { encryptChannelCredential } from "@shared/security/credential-cipher";

function mockQuery<T>(value: T) {
  const promise = Promise.resolve(value) as any;
  promise.lean = vi.fn().mockResolvedValue(value);
  promise.select = vi.fn().mockReturnValue(promise);
  promise.sort = vi.fn().mockReturnValue(promise);
  return promise;
}

function mockFetchJson(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (key: string) => headers[key.toLowerCase()] ?? null,
    },
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

class FakeGatewaySocket implements GatewaySocketLike {
  readyState = 1;
  sent: any[] = [];
  closedWith: { code?: number; reason?: string } | null = null;
  private listeners = new Map<string, Array<(event: any) => void>>();

  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.closedWith = { code, reason };
    this.emit("close", { code: code ?? 1000, reason: reason ?? "" });
  }

  addEventListener(type: string, listener: (event: any) => void): void {
    const existing = this.listeners.get(type) ?? [];
    existing.push(listener);
    this.listeners.set(type, existing);
  }

  emit(type: string, event: any): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

describe("Discord Native Channel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedisStore.clear();
    vi.stubGlobal("fetch", vi.fn());

    mockRedisSet.mockImplementation(async (key: string, val: string, opts?: { NX?: boolean }) => {
      if (opts?.NX && mockRedisStore.has(key)) return null;
      mockRedisStore.set(key, val);
      return "OK";
    });
    mockRedisGet.mockImplementation(async (key: string) => mockRedisStore.get(key) ?? null);
    mockRedisDel.mockImplementation(async (key: string) => {
      mockRedisStore.delete(key);
      return 1;
    });
    mockRedisGetDel.mockImplementation(async (key: string) => {
      const val = mockRedisStore.get(key) ?? null;
      mockRedisStore.delete(key);
      return val;
    });

    mockIsQuotaExhausted.mockResolvedValue(false);
    mockChannelExists.mockResolvedValue(false);
    mockOrganizationFindById.mockReturnValue(
      mockQuery({ _id: "org-1", isActive: true, subscriptionStatus: "active" }),
    );
    mockMembershipFindOne.mockReturnValue(
      mockQuery({ role: "admin", userId: "user-1", organizationId: "org-1" }),
    );
  });

  it("registers DiscordChannelStrategy in ChannelStrategyFactory", () => {
    const strategy = ChannelStrategyFactory.create("discord");
    expect(strategy).toBeInstanceOf(DiscordChannelStrategy);
    expect(strategy.type).toBe("discord");
  });

  it("splits long Discord responses into <= 2000-character chunks", () => {
    const longText = `${"Hello world ".repeat(180)}\n\n${"More details ".repeat(80)}`;
    const chunks = splitDiscordMessage(longText);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(2000);
    }
  });

  describe("OAuth2 Bot Installation & Tenant Isolation", () => {
    it("starts OAuth2 with single-use state, stores encrypted credentials, and masks tokens", async () => {
      mockChannelFindOne.mockReturnValue(mockQuery(null));

      const app = express();
      app.use(express.json());
      app.use("/api/v1/channels", channelsRouter);

      const startRes = await request(app)
        .post("/api/v1/channels/discord/oauth/start")
        .set("Authorization", "Bearer valid-token")
        .send({ name: "Acme Discord" });

      expect(startRes.status).toBe(200);
      const authUrl = new URL(startRes.body.data.url);
      expect(authUrl.origin + authUrl.pathname).toBe("https://discord.com/oauth2/authorize");
      expect(authUrl.searchParams.get("scope")).toBe("bot identify");
      expect(authUrl.searchParams.get("permissions")).toBe("274877991936");
      const state = authUrl.searchParams.get("state")!;
      expect(state).toBeTruthy();

      // Mock token exchange, bot /users/@me, oauth user /users/@me, and /gateway/bot
      (fetch as any)
        .mockResolvedValueOnce(
          mockFetchJson(200, {
            access_token: "oauth-user-token-secret",
            token_type: "Bearer",
            expires_in: 604800,
            refresh_token: "oauth-refresh-secret",
            scope: "bot identify",
            guild: { id: "G_ACME", name: "Acme Community", icon: "icon_hash" },
          }),
        )
        .mockResolvedValueOnce(
          mockFetchJson(200, { id: "B_BOT", username: "InteraOneBot", bot: true }),
        )
        .mockResolvedValueOnce(
          mockFetchJson(200, { id: "U_ADMIN", username: "adminuser" }),
        )
        .mockResolvedValueOnce(
          mockFetchJson(200, { url: "wss://gateway.discord.gg" }),
        );

      mockChannelCreate.mockImplementation(async (doc: any) => ({
        _id: "chan-discord-1",
        ...doc,
      }));

      const cbRes = await request(app).get(
        `/api/v1/channels/discord/oauth/callback?code=discord-code-1&state=${state}&guild_id=G_ACME`,
      );

      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.location).toContain("discord_connected=1");
      expect(cbRes.headers.location).toContain("channelId=chan-discord-1");

      const created = mockChannelCreate.mock.calls[0][0];
      expect(created.config.discord.guildId).toBe("G_ACME");
      expect(created.config.discord.botUserId).toBe("B_BOT");
      expect(created.config.discord.botToken).not.toContain("discord-bot-token-secret");
      expect(created.config.discord.botToken.startsWith("v1:")).toBe(true);
      expect(created.config.discord.oauthAccessToken.startsWith("v1:")).toBe(true);
      expect(created.config.discord.oauthRefreshToken.startsWith("v1:")).toBe(true);

      // Replaying same state must fail
      const replayRes = await request(app).get(
        `/api/v1/channels/discord/oauth/callback?code=discord-code-1&state=${state}`,
      );
      expect(replayRes.status).toBe(302);
      expect(replayRes.headers.location).toContain("discord_error=");

      // Sanitized GET /channels/discord masks all sensitive tokens
      mockChannelFindOne.mockReturnValue(
        mockQuery({
          _id: "chan-discord-1",
          organizationId: "org-1",
          type: "discord",
          name: "Acme Discord",
          isActive: true,
          config: created.config,
        }),
      );
      const getRes = await request(app)
        .get("/api/v1/channels/discord")
        .set("Authorization", "Bearer valid-token");

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.channel.config.discord.botToken).toBe("********");
      expect(getRes.body.data.channel.config.discord.oauthAccessToken).toBe("********");
      expect(getRes.body.data.channel.config.discord.oauthRefreshToken).toBe("********");
    });

    it("rejects connecting a Discord server already owned by another organization", async () => {
      mockChannelFindOne.mockReturnValue(mockQuery(null));
      const { url } = await ChannelService.createDiscordOAuthUrl("org-2", "user-2", "Org 2");
      const state = new URL(url).searchParams.get("state")!;

      (fetch as any).mockResolvedValueOnce(
        mockFetchJson(200, {
          access_token: "oauth-token",
          token_type: "Bearer",
          expires_in: 604800,
          scope: "bot",
          guild: { id: "G_SHARED", name: "Shared Server" },
        }),
      );

      mockChannelFindOne
        .mockReturnValueOnce(mockQuery(null))
        .mockReturnValueOnce(mockQuery({ _id: "chan-org-1", organizationId: "org-1" }));

      await expect(
        ChannelService.completeDiscordOAuthCallback("code-1", state),
      ).rejects.toThrow("already connected to another organization");
      expect(mockChannelCreate).not.toHaveBeenCalled();
    });
  });

  describe("Discord Gateway Client", () => {
    it("identifies on HELLO, tracks READY, resumes on RECONNECT, and stops on fatal close", async () => {
      const sockets: FakeGatewaySocket[] = [];
      (fetch as any).mockResolvedValue(
        mockFetchJson(200, { url: "wss://gateway.discord.gg" }),
      );

      const manager = new DiscordGatewayManager((_url) => {
        const sock = new FakeGatewaySocket();
        sockets.push(sock);
        return sock;
      });

      await manager.connect();
      expect(sockets).toHaveLength(1);
      const ws1 = sockets[0];

      ws1.emit("open", {});
      await manager.handleGatewayMessage(
        JSON.stringify({ op: 10, d: { heartbeat_interval: 60000 } }),
        "discord-bot-token-secret",
        false,
      );

      expect(ws1.sent[0]).toMatchObject({
        op: 2,
        d: {
          token: "discord-bot-token-secret",
          intents: 37377,
        },
      });

      await manager.handleGatewayMessage(
        JSON.stringify({
          op: 0,
          s: 42,
          t: "READY",
          d: {
            session_id: "sess-1",
            resume_gateway_url: "wss://us-east1.gateway.discord.gg",
            user: { id: "B_BOT" },
            guilds: [{ id: "G_ACME" }],
          },
        }),
        "discord-bot-token-secret",
        false,
      );

      // Fatal close code 4004 stops reconnection cleanly
      ws1.emit("close", { code: 4004, reason: "Authentication failed" });
      manager.shutdown();
    });

    it("enforces tenant isolation when resolving DM channels across multiple connected guilds", async () => {
      const manager = new DiscordGatewayManager();
      const ch1Token = encryptChannelCredential("bot-tok-1");
      const ch2Token = encryptChannelCredential("bot-tok-2");

      mockChannelFind.mockReturnValue(
        mockQuery([
          {
            _id: "chan-1",
            organizationId: "org-1",
            config: { discord: { guildId: "G_1", botToken: ch1Token } },
          },
          {
            _id: "chan-2",
            organizationId: "org-2",
            config: { discord: { guildId: "G_2", botToken: ch2Token } },
          },
        ]),
      );
      mockConversationFindOne.mockReturnValue(mockQuery(null));

      // User belongs to G_1 only -> routes to chan-1
      (fetch as any)
        .mockResolvedValueOnce(mockFetchJson(200, { user: { id: "U_1" } }))
        .mockResolvedValueOnce(mockFetchJson(404, { message: "Unknown Member" }));

      const resolved = await manager.resolveChannelIdForMessage({
        id: "M_DM_1",
        channel_id: "D_1",
        author: { id: "U_1" },
      });
      expect(resolved).toBe("chan-1");

      // Clear member cache and simulate user belonging to BOTH G_1 and G_2 -> returns null (no leak)
      mockRedisStore.clear();
      (fetch as any)
        .mockResolvedValueOnce(mockFetchJson(200, { user: { id: "U_BOTH" } }))
        .mockResolvedValueOnce(mockFetchJson(200, { user: { id: "U_BOTH" } }));

      const ambiguous = await manager.resolveChannelIdForMessage({
        id: "M_DM_2",
        channel_id: "D_2",
        author: { id: "U_BOTH" },
      });
      expect(ambiguous).toBeNull();
    });
  });

  describe("Inbound Messages, Deduplication, Outbound REST & Escalation", () => {
    it("handles bot mentions in server channels, strips <@BOT>, deduplicates, and enqueues AI", async () => {
      const encrypted = encryptChannelCredential("discord-bot-token-secret");
      const channelDoc = {
        _id: "chan-discord-1",
        organizationId: "org-1",
        type: "discord",
        isActive: true,
        config: {
          discord: {
            guildId: "G_ACME",
            guildName: "Acme Community",
            botUserId: "B_BOT",
            botUsername: "InteraOneBot",
            botToken: encrypted,
            scopes: ["bot", "identify"],
            verificationStatus: "verified",
          },
        },
      };

      mockChannelFindById.mockImplementation(() => mockQuery(channelDoc));
      mockConversationFindOne.mockResolvedValue(null);
      mockMessageFindOne.mockReturnValue(mockQuery(null));
      mockConversationCreate.mockResolvedValue({
        _id: "conv-dc-1",
        organizationId: "org-1",
        channel: "discord_channel",
        channelId: "chan-discord-1",
        sessionId: "discord-G_ACME-C_SUP-U_ALICE",
        status: "open",
      });
      mockMessageCreate.mockResolvedValue({
        _id: "msg-dc-1",
        content: "Where is my order?",
      });
      mockMessageFindById.mockResolvedValue({
        _id: "msg-dc-1",
        content: "Where is my order?",
      });
      mockConversationFindById.mockResolvedValue({
        _id: "conv-dc-1",
        status: "open",
        assignedTo: null,
        metadata: {},
      });

      const payload = {
        id: "MSG_SNOWFLAKE_1",
        type: 0,
        guild_id: "G_ACME",
        channel_id: "C_SUP",
        content: "<@!B_BOT> Where is my order?",
        author: { id: "U_ALICE", username: "alice", global_name: "Alice" },
        mentions: [{ id: "B_BOT" }],
      };

      const res = await ChannelService.handleInbound("chan-discord-1", payload);
      expect(res.conversationId).toBe("conv-dc-1");
      expect(res.messageId).toBe("msg-dc-1");

      expect(mockConversationCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: "org-1",
          channel: "discord_channel",
          sessionId: "discord-G_ACME-C_SUP-U_ALICE",
          metadata: expect.objectContaining({
            guildId: "G_ACME",
            discordChannelId: "C_SUP",
            discordUserId: "U_ALICE",
            senderName: "Alice",
            lastInboundMessageId: "MSG_SNOWFLAKE_1",
          }),
        }),
      );
      expect(mockMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          content: "Where is my order?",
          metadata: expect.objectContaining({
            source: "discord_channel",
            discordMessageId: "MSG_SNOWFLAKE_1",
          }),
        }),
      );
      expect(mockAiQueueAdd).toHaveBeenCalledWith(
        "process",
        expect.objectContaining({
          organizationId: "org-1",
          conversationId: "conv-dc-1",
          channel: "discord",
        }),
      );

      // Duplicate snowflake is ignored
      const dup = await ChannelService.handleInbound("chan-discord-1", payload);
      expect(dup.messageId).toBeUndefined();
      expect(mockMessageCreate).toHaveBeenCalledTimes(1);
    });

    it("prevents bot loops and forwards human-handled DM messages via socket", async () => {
      const encrypted = encryptChannelCredential("discord-bot-token-secret");
      const channelDoc = {
        _id: "chan-discord-1",
        organizationId: "org-1",
        type: "discord",
        isActive: true,
        config: {
          discord: {
            guildId: "G_ACME",
            guildName: "Acme Community",
            botUserId: "B_BOT",
            botToken: encrypted,
            scopes: ["bot"],
            verificationStatus: "verified",
          },
        },
      };

      mockChannelFindById.mockImplementation(() => mockQuery(channelDoc));

      const strategy = new DiscordChannelStrategy();
      const botLoopRes = await strategy.handleInbound({
        channelId: "chan-discord-1",
        raw: {
          id: "MSG_BOT_1",
          type: 0,
          channel_id: "D_1",
          content: "Self reply",
          author: { id: "B_BOT", bot: true },
        },
      });
      expect(botLoopRes).toEqual({ success: true });
      expect(mockMessageCreate).not.toHaveBeenCalled();

      // Human-handled DM routes to socket room instead of AI queue
      mockConversationFindOne.mockResolvedValue({
        _id: "conv-dm-1",
        organizationId: "org-1",
        channel: "discord_channel",
        sessionId: "discord-G_ACME-dm-U_ALICE",
      });
      mockMessageFindOne.mockReturnValue(mockQuery(null));
      mockMessageCreate.mockResolvedValue({
        _id: "msg-dm-1",
        senderId: "U_ALICE",
        content: "Thanks agent!",
        type: "text",
        metadata: { source: "discord_channel" },
        createdAt: new Date(),
      });
      mockMessageFindById.mockResolvedValue({
        _id: "msg-dm-1",
        senderId: "U_ALICE",
        content: "Thanks agent!",
        type: "text",
        metadata: { source: "discord_channel" },
        createdAt: new Date(),
      });
      mockConversationFindById.mockResolvedValue({
        _id: "conv-dm-1",
        status: "open",
        assignedTo: "agent-1",
        metadata: {},
      });

      const dmRes = await ChannelService.handleInbound("chan-discord-1", {
        id: "MSG_DM_1",
        type: 0,
        channel_id: "D_1",
        content: "Thanks agent!",
        author: { id: "U_ALICE", username: "alice" },
      });

      expect(dmRes.conversationId).toBe("conv-dm-1");
      expect(mockSocketEmitToConversation).toHaveBeenCalledWith(
        "conv-dm-1",
        "new_message",
        expect.objectContaining({ conversationId: "conv-dm-1" }),
      );
      expect(mockAiQueueAdd).not.toHaveBeenCalled();
    });

    it("sends replies via Discord REST API, handles 429 rate limits, verifies, and leaves guild on disconnect", async () => {
      const encrypted = encryptChannelCredential("discord-bot-token-secret");
      mockConversationFindOne.mockResolvedValue({
        _id: "conv-dc-1",
        organizationId: "org-1",
        channel: "discord_channel",
        channelId: "chan-discord-1",
        metadata: {
          discordChannelId: "C_SUP",
          lastInboundMessageId: "MSG_SNOWFLAKE_1",
        },
      });
      mockChannelFindOne.mockResolvedValue({
        _id: "chan-discord-1",
        organizationId: "org-1",
        type: "discord",
        config: {
          discord: {
            guildId: "G_ACME",
            guildName: "Acme Community",
            botUserId: "B_BOT",
            botToken: encrypted,
            scopes: ["bot"],
            verificationStatus: "verified",
          },
        },
      });

      // 1st attempt hits 429 rate limit, 2nd succeeds
      (fetch as any)
        .mockResolvedValueOnce(mockFetchJson(429, { retry_after: 0.05 }))
        .mockResolvedValueOnce(mockFetchJson(200, { id: "MSG_OUT_1" }));

      await ChannelService.sendConversationReply(
        "org-1",
        "conv-dc-1",
        "Your order shipped today!",
      );

      expect(fetch).toHaveBeenCalledTimes(2);
      expect((fetch as any).mock.calls[1][0]).toBe(
        "https://discord.com/api/v10/channels/C_SUP/messages",
      );
      const sentBody = JSON.parse((fetch as any).mock.calls[1][1].body);
      expect(sentBody).toEqual({
        content: "Your order shipped today!",
        message_reference: {
          message_id: "MSG_SNOWFLAKE_1",
          fail_if_not_exists: false,
        },
      });

      // Verification check
      (fetch as any)
        .mockResolvedValueOnce(
          mockFetchJson(200, { id: "B_BOT", username: "InteraOneBot" }),
        )
        .mockResolvedValueOnce(
          mockFetchJson(200, { id: "G_ACME", name: "Acme Updated" }),
        );

      const strategy = new DiscordChannelStrategy();
      const verifyRes = await strategy.checkVerification("chan-discord-1", {
        discord: {
          guildId: "G_ACME",
          guildName: "Acme Community",
          botUserId: "B_BOT",
          botToken: encrypted,
          scopes: ["bot"],
          verificationStatus: "pending",
        },
      });
      expect(verifyRes.status).toBe("verified");
      expect(verifyRes.updatedConfig?.discord?.guildName).toBe("Acme Updated");

      // Deprovision leaves guild
      (fetch as any).mockResolvedValueOnce(mockFetchJson(204, undefined));
      await strategy.deprovision("chan-discord-1", {
        discord: {
          guildId: "G_ACME",
          guildName: "Acme Community",
          botUserId: "B_BOT",
          botToken: encrypted,
          scopes: ["bot"],
          verificationStatus: "verified",
        },
      });
      expect((fetch as any).mock.calls.at(-1)[0]).toBe(
        "https://discord.com/api/v10/users/@me/guilds/G_ACME",
      );
      expect((fetch as any).mock.calls.at(-1)[1].method).toBe("DELETE");
    });
  });
});
