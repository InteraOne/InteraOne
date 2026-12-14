import { createHmac } from "node:crypto";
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
  mockChannelFindByIdAndDelete,
  mockConversationFindOne,
  mockConversationCreate,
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
  mockChannelFindByIdAndDelete: vi.fn(),
  mockConversationFindOne: vi.fn(),
  mockConversationCreate: vi.fn(),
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
      clientId: "slack-client-id-123",
      clientSecret: "slack-client-secret-456",
      signingSecret: "slack-signing-secret-789",
      redirectUri: undefined,
      scopes: [
        "app_mentions:read",
        "channels:history",
        "groups:history",
        "im:history",
        "mpim:history",
        "chat:write",
        "users:read",
        "users:read.email",
      ],
      tokenEncryptionKey: "test-slack-encryption-key",
    },
  };
  return { default: mockConfig, config: mockConfig };
});

vi.mock("@shared/infra/redis", () => ({
  redisClient: {
    isReady: true,
    set: mockRedisSet,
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
    findByIdAndDelete: mockChannelFindByIdAndDelete,
  },
}));

vi.mock("@shared/models", () => ({
  Conversation: {
    findOne: mockConversationFindOne,
    create: mockConversationCreate,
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
  SlackChannelStrategy,
  verifySlackSignature,
} from "@modules/channels/strategies/SlackChannelStrategy";
import { ChannelStrategyFactory } from "@modules/channels/core/ChannelStrategyFactory";
import { ChannelService } from "@modules/channels/channels.service";
import { channelsRouter } from "@modules/channels/channels.routes";
import { encryptChannelCredential } from "@shared/security/credential-cipher";
import { parseSlackMrkdwn } from "@shared/utils/markdown";

function signSlackBody(body: string, timestamp: number, secret = "slack-signing-secret-789") {
  const base = `v0:${timestamp}:${body}`;
  return "v0=" + createHmac("sha256", secret).update(base, "utf8").digest("hex");
}

function mockQuery<T>(value: T) {
  const promise = Promise.resolve(value) as any;
  promise.lean = vi.fn().mockResolvedValue(value);
  promise.select = vi.fn().mockReturnValue(promise);
  return promise;
}

describe("Slack Native Channel", () => {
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
    mockOrganizationFindById.mockReturnValue(
      mockQuery({ _id: "org-1", isActive: true, subscriptionStatus: "active" }),
    );
    mockMembershipFindOne.mockReturnValue(
      mockQuery({ role: "admin", userId: "user-1", organizationId: "org-1" }),
    );
  });

  it("registers SlackChannelStrategy in ChannelStrategyFactory", () => {
    const strategy = ChannelStrategyFactory.create("slack");
    expect(strategy).toBeInstanceOf(SlackChannelStrategy);
    expect(strategy.type).toBe("slack");
  });

  describe("Signature verification", () => {
    it("accepts a valid v0 HMAC-SHA256 signature within 5 minutes", () => {
      const now = 1700000100;
      const body = JSON.stringify({ type: "url_verification", challenge: "abc" });
      const sig = signSlackBody(body, now);

      const res = verifySlackSignature({
        signingSecret: "slack-signing-secret-789",
        timestampHeader: String(now),
        signatureHeader: sig,
        rawBody: body,
        nowSeconds: now + 30,
      });

      expect(res.valid).toBe(true);
    });

    it("rejects tampered signatures and expired timestamps", () => {
      const now = 1700000100;
      const body = JSON.stringify({ type: "url_verification", challenge: "abc" });
      const sig = signSlackBody(body, now);

      expect(
        verifySlackSignature({
          signingSecret: "slack-signing-secret-789",
          timestampHeader: String(now),
          signatureHeader: "v0=" + "0".repeat(64),
          rawBody: body,
          nowSeconds: now,
        }).valid,
      ).toBe(false);

      expect(
        verifySlackSignature({
          signingSecret: "slack-signing-secret-789",
          timestampHeader: String(now - 301),
          signatureHeader: signSlackBody(body, now - 301),
          rawBody: body,
          nowSeconds: now,
        }).valid,
      ).toBe(false);

      expect(
        verifySlackSignature({
          signingSecret: "",
          timestampHeader: String(now),
          signatureHeader: sig,
          rawBody: body,
          nowSeconds: now,
        }).valid,
      ).toBe(false);
    });
  });

  describe("Markdown to Slack mrkdwn conversion", () => {
    it("formats headings, bold, links, and bullets for Slack", () => {
      const result = parseSlackMrkdwn(
        "## Help\n\n**Bold** and ~~old~~\n- Visit [Docs](https://docs.example.com)",
      );
      expect(result).toContain("*Help*");
      expect(result).toContain("*Bold* and ~old~");
      expect(result).toContain("• Visit <https://docs.example.com|Docs>");
    });
  });

  describe("OAuth v2 & Tenant Isolation", () => {
    it("generates OAuth URL with single-use state and completes callback with encrypted bot token", async () => {
      mockChannelFindOne.mockReturnValue(mockQuery(null));

      const app = express();
      app.use(express.json());
      app.use("/api/v1/channels", channelsRouter);

      const startRes = await request(app)
        .post("/api/v1/channels/slack/oauth/start")
        .set("Authorization", "Bearer valid-token")
        .send({ name: "Acme Slack" });

      expect(startRes.status).toBe(200);
      const authUrl = new URL(startRes.body.data.url);
      expect(authUrl.origin + authUrl.pathname).toBe("https://slack.com/oauth/v2/authorize");
      const state = authUrl.searchParams.get("state");
      expect(state).toBeTruthy();

      // Mock Slack oauth.v2.access response
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          app_id: "A123",
          access_token: "xoxb-super-secret-token",
          scope: "app_mentions:read,chat:write",
          bot_user_id: "U_BOT",
          team: { id: "T_ACME", name: "Acme Workspace" },
          authed_user: { id: "U_ADMIN" },
        }),
      });

      mockChannelCreate.mockImplementation(async (doc: any) => ({
        _id: "chan-slack-1",
        ...doc,
      }));

      const cbRes = await request(app)
        .get(`/api/v1/channels/slack/oauth/callback?code=oauth-code-1&state=${state}`);

      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.location).toContain("slack_connected=1");
      expect(cbRes.headers.location).toContain("channelId=chan-slack-1");

      // Token stored encrypted, never plaintext
      const createdPayload = mockChannelCreate.mock.calls[0][0];
      expect(createdPayload.config.slack.botToken).not.toContain("xoxb-super-secret-token");
      expect(createdPayload.config.slack.botToken.startsWith("v1:")).toBe(true);
      expect(createdPayload.config.slack.teamId).toBe("T_ACME");

      // Replaying same state must fail
      const replayRes = await request(app)
        .get(`/api/v1/channels/slack/oauth/callback?code=oauth-code-1&state=${state}`);
      expect(replayRes.status).toBe(302);
      expect(replayRes.headers.location).toContain("slack_error=");
    });

    it("rejects connecting a Slack workspace already owned by another organization", async () => {
      mockChannelFindOne.mockReturnValue(mockQuery(null));
      const { url } = await ChannelService.createSlackOAuthUrl("org-2", "user-2", "Org 2 Slack");
      const state = new URL(url).searchParams.get("state")!;

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          access_token: "xoxb-other-token",
          bot_user_id: "U_BOT",
          team: { id: "T_ACME", name: "Acme Workspace" },
        }),
      });

      // 1st findOne (for org-2) -> null; 2nd findOne (for teamId T_ACME) -> belongs to org-1
      mockChannelFindOne
        .mockReturnValueOnce(mockQuery(null))
        .mockReturnValueOnce(mockQuery({ _id: "chan-org-1", organizationId: "org-1" }));

      await expect(
        ChannelService.completeSlackOAuthCallback("code-1", state),
      ).rejects.toThrow("already connected to another organization");
      expect(mockChannelCreate).not.toHaveBeenCalled();
    });

    it("masks botToken in GET /channels/slack responses", async () => {
      const encrypted = encryptChannelCredential("xoxb-secret-value");
      mockChannelFindOne.mockReturnValue(
        mockQuery({
          _id: "chan-slack-1",
          organizationId: "org-1",
          type: "slack",
          name: "Acme Slack",
          isActive: true,
          config: {
            slack: {
              teamId: "T_ACME",
              teamName: "Acme",
              botUserId: "U_BOT",
              botToken: encrypted,
              scopes: ["chat:write"],
              verificationStatus: "verified",
            },
          },
        }),
      );

      const app = express();
      app.use(express.json());
      app.use("/api/v1/channels", channelsRouter);

      const res = await request(app)
        .get("/api/v1/channels/slack")
        .set("Authorization", "Bearer valid-token");

      expect(res.status).toBe(200);
      expect(res.body.data.channel.config.slack.botToken).toBe("********");
    });
  });

  describe("Events API Webhook & Inbound Processing", () => {
    it("verifies signature and responds to url_verification challenges", async () => {
      const app = express();
      app.use("/api/v1/channels", channelsRouter);

      const payload = JSON.stringify({
        type: "url_verification",
        challenge: "challenge-xyz",
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = signSlackBody(payload, ts);

      const badRes = await request(app)
        .post("/api/v1/channels/slack/events")
        .set("Content-Type", "application/json")
        .set("X-Slack-Request-Timestamp", String(ts))
        .set("X-Slack-Signature", "v0=invalid")
        .send(payload);
      expect(badRes.status).toBe(401);

      const okRes = await request(app)
        .post("/api/v1/channels/slack/events")
        .set("Content-Type", "application/json")
        .set("X-Slack-Request-Timestamp", String(ts))
        .set("X-Slack-Signature", sig)
        .send(payload);
      expect(okRes.status).toBe(200);
      expect(okRes.body).toEqual({ challenge: "challenge-xyz" });
    });

    it("handles bot mentions, creates threaded conversation, strips bot mention, and deduplicates", async () => {
      const encrypted = encryptChannelCredential("xoxb-live-bot-token");
      const channelDoc = {
        _id: "chan-slack-1",
        organizationId: "org-1",
        type: "slack",
        isActive: true,
        config: {
          slack: {
            teamId: "T_ACME",
            teamName: "Acme Workspace",
            botUserId: "U_BOT",
            botToken: encrypted,
            scopes: ["app_mentions:read", "chat:write"],
            verificationStatus: "verified",
          },
        },
      };

      mockChannelFindById.mockImplementation(() => mockQuery(channelDoc));
      mockConversationFindOne.mockResolvedValue(null);
      mockMessageFindOne.mockReturnValue(mockQuery(null));
      mockConversationCreate.mockResolvedValue({
        _id: "conv-1",
        organizationId: "org-1",
        channel: "slack_channel",
        channelId: "chan-slack-1",
        sessionId: "slack-T_ACME-C_SUP-1700000001.000100",
        status: "open",
        metadata: {
          teamId: "T_ACME",
          slackChannelId: "C_SUP",
          threadTs: "1700000001.000100",
        },
      });
      mockMessageCreate.mockResolvedValue({
        _id: "msg-1",
        content: "How do I reset my password?",
      });
      mockMessageFindById.mockResolvedValue({
        _id: "msg-1",
        content: "How do I reset my password?",
      });
      mockConversationFindById.mockResolvedValue({
        _id: "conv-1",
        status: "open",
        assignedTo: null,
        metadata: {},
      });

      // users.info lookup
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          user: {
            profile: {
              display_name: "Alice",
              email: "alice@acme.com",
            },
          },
        }),
      });

      const appMentionPayload = {
        type: "event_callback",
        team_id: "T_ACME",
        event_id: "Ev_1",
        event: {
          type: "app_mention",
          user: "U_ALICE",
          channel: "C_SUP",
          channel_type: "channel",
          ts: "1700000001.000100",
          text: "<@U_BOT> How do I reset my password?",
        },
      };

      const inboundRes = await ChannelService.handleInbound("chan-slack-1", appMentionPayload);
      expect(inboundRes.conversationId).toBe("conv-1");
      expect(inboundRes.messageId).toBe("msg-1");

      expect(mockConversationCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: "org-1",
          channel: "slack_channel",
          sessionId: "slack-T_ACME-C_SUP-1700000001.000100",
          metadata: expect.objectContaining({
            slackChannelId: "C_SUP",
            threadTs: "1700000001.000100",
            senderName: "Alice",
            senderEmail: "alice@acme.com",
          }),
        }),
      );
      expect(mockMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          content: "How do I reset my password?",
          metadata: expect.objectContaining({
            source: "slack_channel",
            slackTs: "1700000001.000100",
          }),
        }),
      );
      expect(mockAiQueueAdd).toHaveBeenCalledWith(
        "process",
        expect.objectContaining({
          organizationId: "org-1",
          conversationId: "conv-1",
          channel: "slack",
        }),
      );

      // Overlapping `message` event for the exact same ts must be deduplicated
      const duplicateMessageEvent = {
        type: "event_callback",
        team_id: "T_ACME",
        event_id: "Ev_2",
        event: {
          type: "message",
          user: "U_ALICE",
          channel: "C_SUP",
          channel_type: "channel",
          ts: "1700000001.000100",
          text: "<@U_BOT> How do I reset my password?",
        },
      };
      const dupRes = await ChannelService.handleInbound("chan-slack-1", duplicateMessageEvent);
      expect(dupRes.messageId).toBeUndefined();
      expect(mockMessageCreate).toHaveBeenCalledTimes(1);
    });

    it("processes threaded follow-up replies in an active bot thread without @mention", async () => {
      const encrypted = encryptChannelCredential("xoxb-live-bot-token");
      mockChannelFindById.mockReturnValue(
        mockQuery({
          _id: "chan-slack-1",
          organizationId: "org-1",
          type: "slack",
          isActive: true,
          config: {
            slack: {
              teamId: "T_ACME",
              teamName: "Acme",
              botUserId: "U_BOT",
              botToken: encrypted,
              scopes: ["channels:history", "chat:write"],
              verificationStatus: "verified",
            },
          },
        }),
      );
      mockConversationFindOne.mockResolvedValue({
        _id: "conv-1",
        organizationId: "org-1",
        channel: "slack_channel",
        sessionId: "slack-T_ACME-C_SUP-1700000001.000100",
      });
      mockMessageFindOne.mockReturnValue(mockQuery(null));
      mockMessageCreate.mockResolvedValue({
        _id: "msg-2",
        content: "Here is my order #1234",
      });

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          user: { real_name: "Alice" },
        }),
      });

      const strategy = new SlackChannelStrategy();
      const result = await strategy.handleInbound({
        channelId: "chan-slack-1",
        raw: {
          type: "event_callback",
          team_id: "T_ACME",
          event_id: "Ev_thread_reply",
          event: {
            type: "message",
            user: "U_ALICE",
            channel: "C_SUP",
            channel_type: "channel",
            ts: "1700000010.000200",
            thread_ts: "1700000001.000100",
            text: "Here is my order #1234",
          },
        },
      });

      expect(result.success).toBe(true);
      expect(result.conversationId).toBe("conv-1");
      expect(result.messageId).toBe("msg-2");
    });

    it("ignores bot self-messages and unmentioned top-level channel messages", async () => {
      const encrypted = encryptChannelCredential("xoxb-live-bot-token");
      mockChannelFindById.mockReturnValue(
        mockQuery({
          _id: "chan-slack-1",
          organizationId: "org-1",
          type: "slack",
          isActive: true,
          config: {
            slack: {
              teamId: "T_ACME",
              teamName: "Acme",
              botUserId: "U_BOT",
              botToken: encrypted,
              scopes: ["channels:history"],
              verificationStatus: "verified",
            },
          },
        }),
      );
      mockConversationFindOne.mockResolvedValue(null);

      const strategy = new SlackChannelStrategy();

      // Bot's own message
      const selfRes = await strategy.handleInbound({
        channelId: "chan-slack-1",
        raw: {
          type: "event_callback",
          team_id: "T_ACME",
          event_id: "Ev_self",
          event: {
            type: "message",
            user: "U_BOT",
            bot_id: "B_BOT",
            channel: "C_SUP",
            ts: "1700000020.000100",
            text: "Bot reply",
          },
        },
      });
      expect(selfRes).toEqual({ success: true });

      // Random top-level message in channel without mentioning bot
      const chatterRes = await strategy.handleInbound({
        channelId: "chan-slack-1",
        raw: {
          type: "event_callback",
          team_id: "T_ACME",
          event_id: "Ev_chatter",
          event: {
            type: "message",
            user: "U_BOB",
            channel: "C_SUP",
            channel_type: "channel",
            ts: "1700000021.000100",
            text: "Anyone grabbing lunch?",
          },
        },
      });
      expect(chatterRes).toEqual({ success: true });
      expect(mockMessageCreate).not.toHaveBeenCalled();
    });

    it("routes direct messages (im) and forwards human-handled messages via socket", async () => {
      const encrypted = encryptChannelCredential("xoxb-dm-token");
      const channelDoc = {
        _id: "chan-slack-1",
        organizationId: "org-1",
        type: "slack",
        isActive: true,
        config: {
          slack: {
            teamId: "T_ACME",
            teamName: "Acme",
            botUserId: "U_BOT",
            botToken: encrypted,
            scopes: ["im:history", "chat:write"],
            verificationStatus: "verified",
          },
        },
      };

      mockChannelFindById.mockImplementation(() => mockQuery(channelDoc));
      mockConversationFindOne.mockResolvedValue(null);
      mockMessageFindOne.mockReturnValue(mockQuery(null));
      mockConversationCreate.mockResolvedValue({
        _id: "conv-dm-1",
        organizationId: "org-1",
        channel: "slack_channel",
        channelId: "chan-slack-1",
        sessionId: "slack-T_ACME-D_123",
      });
      mockMessageCreate.mockResolvedValue({
        _id: "msg-dm-1",
        senderId: "U_ALICE",
        content: "Hi there!",
        type: "text",
        metadata: { source: "slack_channel" },
        createdAt: new Date(),
      });
      mockMessageFindById.mockResolvedValue({
        _id: "msg-dm-1",
        senderId: "U_ALICE",
        content: "Hi there!",
        type: "text",
        metadata: { source: "slack_channel" },
        createdAt: new Date(),
      });
      mockConversationFindById.mockResolvedValue({
        _id: "conv-dm-1",
        status: "open",
        assignedTo: "agent-1",
        metadata: {},
      });

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          user: { profile: { display_name: "Alice" } },
        }),
      });

      const res = await ChannelService.handleInbound("chan-slack-1", {
        type: "event_callback",
        team_id: "T_ACME",
        event_id: "Ev_dm_1",
        event: {
          type: "message",
          user: "U_ALICE",
          channel: "D_123",
          channel_type: "im",
          ts: "1700000030.000100",
          text: "Hi there!",
        },
      });

      expect(res.conversationId).toBe("conv-dm-1");
      expect(mockConversationCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: "slack-T_ACME-D_123",
          subject: "Slack DM with Alice",
        }),
      );
      expect(mockSocketEmitToConversation).toHaveBeenCalledWith(
        "conv-dm-1",
        "new_message",
        expect.objectContaining({ conversationId: "conv-dm-1" }),
      );
      expect(mockAiQueueAdd).not.toHaveBeenCalled();
    });

    it("accepts signed event_callback webhook on POST /channels/slack/events", async () => {
      mockChannelFindOne.mockReturnValue(mockQuery(null));

      const app = express();
      app.use("/api/v1/channels", channelsRouter);

      const payload = JSON.stringify({
        type: "event_callback",
        team_id: "T_UNKNOWN",
        event_id: "Ev_hook_1",
        event: {
          type: "app_mention",
          user: "U_1",
          channel: "C_1",
          ts: "1700000040.000100",
          text: "<@U_BOT> hi",
        },
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = signSlackBody(payload, ts);

      const res = await request(app)
        .post("/api/v1/channels/slack/events")
        .set("Content-Type", "application/json")
        .set("X-Slack-Request-Timestamp", String(ts))
        .set("X-Slack-Signature", sig)
        .send(payload);

      expect(res.status).toBe(200);
      expect(mockChannelFindOne).toHaveBeenCalledWith({
        type: "slack",
        "config.slack.teamId": "T_UNKNOWN",
        isActive: true,
      });
    });
  });

  describe("Outbound replies, verification, and disconnection", () => {
    it("verifies bot token via auth.test in checkVerification", async () => {
      const encrypted = encryptChannelCredential("xoxb-verify-token");
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          team_id: "T_ACME",
          team: "Acme Corp",
          user_id: "U_BOT",
        }),
      });

      const strategy = new SlackChannelStrategy();
      const res = await strategy.checkVerification("chan-slack-1", {
        slack: {
          teamId: "T_ACME",
          teamName: "Old Name",
          botUserId: "U_BOT",
          botToken: encrypted,
          scopes: ["chat:write"],
          verificationStatus: "pending",
        },
      });

      expect(res.success).toBe(true);
      expect(res.status).toBe("verified");
      expect(res.updatedConfig?.slack?.teamName).toBe("Acme Corp");
    });
    it("sends threaded replies via chat.postMessage through sendConversationReply", async () => {
      const encrypted = encryptChannelCredential("xoxb-live-bot-token");
      mockConversationFindOne.mockResolvedValue({
        _id: "conv-1",
        organizationId: "org-1",
        channel: "slack_channel",
        channelId: "chan-slack-1",
        sessionId: "slack-T_ACME-C_SUP-1700000001.000100",
        metadata: {
          slackChannelId: "C_SUP",
          threadTs: "1700000001.000100",
        },
      });
      mockChannelFindOne.mockResolvedValue({
        _id: "chan-slack-1",
        organizationId: "org-1",
        type: "slack",
        config: {
          slack: {
            teamId: "T_ACME",
            teamName: "Acme",
            botUserId: "U_BOT",
            botToken: encrypted,
            scopes: ["chat:write"],
            verificationStatus: "verified",
          },
        },
      });

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, ts: "1700000099.000300" }),
      });

      await ChannelService.sendConversationReply(
        "org-1",
        "conv-1",
        "You can reset it from **Settings**.",
      );

      expect(fetch).toHaveBeenCalledWith(
        "https://slack.com/api/chat.postMessage",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer xoxb-live-bot-token",
          }),
        }),
      );
      const sentBody = JSON.parse((fetch as any).mock.calls[0][1].body);
      expect(sentBody).toEqual({
        channel: "C_SUP",
        text: "You can reset it from *Settings*.",
        mrkdwn: true,
        thread_ts: "1700000001.000100",
      });
    });

    it("revokes Slack bot token on deprovision", async () => {
      const encrypted = encryptChannelCredential("xoxb-revoke-token");
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true, revoked: true }),
      });

      const strategy = new SlackChannelStrategy();
      await strategy.deprovision("chan-slack-1", {
        slack: {
          teamId: "T_ACME",
          teamName: "Acme",
          botUserId: "U_BOT",
          botToken: encrypted,
          scopes: ["chat:write"],
          verificationStatus: "verified",
        },
      });

      expect(fetch).toHaveBeenCalledWith(
        "https://slack.com/api/auth.revoke",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer xoxb-revoke-token",
          }),
        }),
      );
    });
  });
});
