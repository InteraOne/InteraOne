import { Channel } from "@shared/models/Channel";
import { Conversation } from "@shared/models";
import config from "@shared/infra/config";
import logger from "@shared/core/logger";
import { decryptChannelCredential } from "@shared/security/credential-cipher";
import {
  discordApiRequest,
  isDiscordUserInGuild,
} from "../strategies/DiscordChannelStrategy";

const DEFAULT_GATEWAY_URL = "wss://gateway.discord.gg/?v=10&encoding=json";
const FATAL_CLOSE_CODES = new Set([4004, 4010, 4011, 4012, 4013, 4014]);
const BASE_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30000;

export interface GatewaySocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "open", listener: () => void): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(
    type: "close",
    listener: (event: { code: number; reason?: string }) => void,
  ): void;
  addEventListener(type: "error", listener: (event: unknown) => void): void;
}

export type GatewaySocketFactory = (url: string) => GatewaySocketLike;

interface DiscordGatewayPayload {
  op: number;
  d: any;
  s?: number | null;
  t?: string | null;
}

export class DiscordGatewayManager {
  private ws: GatewaySocketLike | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatJitterTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatAcked = true;
  private lastSequence: number | null = null;
  private sessionId: string | null = null;
  private resumeGatewayUrl: string | null = null;
  private botUserId: string | null = null;
  private reconnectAttempt = 0;
  private isConnecting = false;
  private stopped = false;

  constructor(
    private readonly socketFactory: GatewaySocketFactory = (url) =>
      new WebSocket(url) as unknown as GatewaySocketLike,
  ) {}

  private clearHeartbeatTimers(): void {
    if (this.heartbeatJitterTimer) {
      clearTimeout(this.heartbeatJitterTimer);
      this.heartbeatJitterTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private resolveBotToken(): string | undefined {
    return config.discord?.botToken?.trim() || undefined;
  }

  private sendPayload(payload: DiscordGatewayPayload): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify(payload));
  }

  private sendHeartbeat(): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    if (!this.heartbeatAcked) {
      logger.warn("[DiscordGateway] Missing HEARTBEAT_ACK — closing zombie connection to reconnect");
      this.ws.close(4000, "Heartbeat timeout");
      return;
    }
    this.heartbeatAcked = false;
    this.sendPayload({ op: 1, d: this.lastSequence });
  }

  private startHeartbeat(intervalMs: number): void {
    this.clearHeartbeatTimers();
    this.heartbeatAcked = true;
    const jitter = Math.max(100, Math.floor(intervalMs * Math.random()));
    this.heartbeatJitterTimer = setTimeout(() => {
      this.sendHeartbeat();
      this.heartbeatTimer = setInterval(() => this.sendHeartbeat(), intervalMs);
    }, jitter);
  }

  private sendIdentifyOrResume(botToken: string, resume: boolean): void {
    if (resume && this.sessionId) {
      this.sendPayload({
        op: 6,
        d: {
          token: botToken,
          session_id: this.sessionId,
          seq: this.lastSequence ?? 0,
        },
      });
      return;
    }

    this.sendPayload({
      op: 2,
      d: {
        token: botToken,
        intents: config.discord?.gatewayIntents ?? 37377,
        properties: {
          os: process.platform,
          browser: "interaone",
          device: "interaone",
        },
      },
    });
  }

  private scheduleReconnect(immediate = false): void {
    if (this.stopped) return;
    this.clearReconnectTimer();

    const delay = immediate
      ? 250
      : Math.min(
          BASE_RECONNECT_DELAY_MS * Math.pow(2, this.reconnectAttempt),
          MAX_RECONNECT_DELAY_MS,
        );
    this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 8);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private async fetchGatewayUrl(botToken: string): Promise<string> {
    if (this.resumeGatewayUrl && this.sessionId) {
      return `${this.resumeGatewayUrl.replace(/\/+$/, "")}/?v=10&encoding=json`;
    }

    try {
      const data = await discordApiRequest<{ url?: string }>("/gateway/bot", {
        authHeader: `Bot ${botToken}`,
      });
      if (data?.url) {
        return `${data.url.replace(/\/+$/, "")}/?v=10&encoding=json`;
      }
    } catch (err: any) {
      logger.warn("[DiscordGateway] Failed to query /gateway/bot; using fallback URL", {
        error: err?.message,
      });
    }

    return DEFAULT_GATEWAY_URL;
  }

  async connect(): Promise<void> {
    if (this.stopped || this.isConnecting) return;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;

    const botToken = this.resolveBotToken();
    if (!botToken) {
      logger.debug("[DiscordGateway] DISCORD_BOT_TOKEN not set; skipping Gateway connection");
      return;
    }

    this.isConnecting = true;
    try {
      const shouldResume = Boolean(this.sessionId && this.resumeGatewayUrl);
      const gatewayUrl = await this.fetchGatewayUrl(botToken);
      const ws = this.socketFactory(gatewayUrl);
      this.ws = ws;

      ws.addEventListener("open", () => {
        logger.info("[DiscordGateway] WebSocket connected", { resume: shouldResume });
      });

      ws.addEventListener("message", (event) => {
        void this.handleGatewayMessage(event.data, botToken, shouldResume);
      });

      ws.addEventListener("close", (event) => {
        this.clearHeartbeatTimers();
        if (this.ws === ws) {
          this.ws = null;
        }
        this.isConnecting = false;

        if (this.stopped) return;

        if (FATAL_CLOSE_CODES.has(event.code)) {
          logger.error("[DiscordGateway] Fatal Gateway close code; stopping reconnection", {
            code: event.code,
            reason: event.reason,
          });
          this.sessionId = null;
          this.resumeGatewayUrl = null;
          this.lastSequence = null;
          return;
        }

        // Non-resumable close codes clear session state
        if (event.code === 1000 || event.code === 4007 || event.code === 4009) {
          this.sessionId = null;
          this.resumeGatewayUrl = null;
          this.lastSequence = null;
        }

        logger.warn("[DiscordGateway] Disconnected; scheduling reconnect", {
          code: event.code,
          reason: event.reason,
        });
        this.scheduleReconnect();
      });

      ws.addEventListener("error", (err) => {
        logger.warn("[DiscordGateway] WebSocket error", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    } catch (err: any) {
      logger.error("[DiscordGateway] Failed to open Gateway connection", {
        error: err?.message,
      });
      this.scheduleReconnect();
    } finally {
      this.isConnecting = false;
    }
  }

  async handleGatewayMessage(
    rawData: unknown,
    botToken: string,
    shouldResume = false,
  ): Promise<void> {
    let payload: DiscordGatewayPayload;
    try {
      const text = typeof rawData === "string" ? rawData : String(rawData);
      payload = JSON.parse(text) as DiscordGatewayPayload;
    } catch {
      return;
    }

    if (typeof payload.s === "number") {
      this.lastSequence = payload.s;
    }

    switch (payload.op) {
      case 10: {
        // HELLO
        const interval = Number(payload.d?.heartbeat_interval || 41250);
        this.startHeartbeat(interval);
        this.sendIdentifyOrResume(botToken, shouldResume);
        break;
      }
      case 1: {
        // HEARTBEAT request
        this.sendPayload({ op: 1, d: this.lastSequence });
        break;
      }
      case 11: {
        // HEARTBEAT_ACK
        this.heartbeatAcked = true;
        break;
      }
      case 7: {
        // RECONNECT
        logger.info("[DiscordGateway] Received OP 7 Reconnect; reconnecting with resume");
        this.ws?.close(4000, "Reconnect requested");
        break;
      }
      case 9: {
        // INVALID_SESSION
        const resumable = payload.d === true;
        if (!resumable) {
          this.sessionId = null;
          this.resumeGatewayUrl = null;
          this.lastSequence = null;
        }
        logger.warn("[DiscordGateway] Received OP 9 Invalid Session", { resumable });
        this.ws?.close(4000, "Invalid session");
        break;
      }
      case 0: {
        // DISPATCH
        await this.handleDispatch(payload.t || "", payload.d);
        break;
      }
      default:
        break;
    }
  }

  private async handleDispatch(eventName: string, data: any): Promise<void> {
    if (eventName === "READY") {
      this.sessionId = data?.session_id || null;
      this.resumeGatewayUrl = data?.resume_gateway_url || null;
      this.botUserId = data?.user?.id || null;
      this.reconnectAttempt = 0;
      logger.info("[DiscordGateway] Gateway READY", {
        botUserId: this.botUserId,
        guilds: Array.isArray(data?.guilds) ? data.guilds.length : 0,
      });
      return;
    }

    if (eventName === "RESUMED") {
      this.reconnectAttempt = 0;
      logger.info("[DiscordGateway] Session RESUMED");
      return;
    }

    if (eventName === "GUILD_DELETE") {
      const guildId = data?.id ? String(data.id) : "";
      if (guildId && data?.unavailable !== true) {
        await Channel.updateOne(
          { type: "discord", "config.discord.guildId": guildId },
          {
            $set: {
              isActive: false,
              "config.discord.verificationStatus": "failed",
            },
          },
        );
        logger.info("[DiscordGateway] Marked Discord channel inactive on GUILD_DELETE", {
          guildId,
        });
      }
      return;
    }

    if (eventName === "MESSAGE_CREATE") {
      await this.routeInboundMessage(data);
    }
  }

  async routeInboundMessage(messageData: any): Promise<void> {
    if (!messageData || messageData.author?.bot || messageData.author?.system) {
      return;
    }
    if (this.botUserId && String(messageData.author?.id) === this.botUserId) {
      return;
    }

    const channelId = await this.resolveChannelIdForMessage(messageData);
    if (!channelId) {
      return;
    }

    // Dynamic import avoids circular module initialization with ChannelService
    const { ChannelService } = await import("../channels.service");
    ChannelService.handleInbound(channelId, messageData).catch((err) => {
      logger.error("[DiscordGateway] Async handleInbound failed", {
        channelId,
        error: err?.message,
      });
    });
  }

  async resolveChannelIdForMessage(messageData: any): Promise<string | null> {
    const guildId = messageData?.guild_id ? String(messageData.guild_id) : "";
    if (guildId) {
      const channel = await Channel.findOne({
        type: "discord",
        "config.discord.guildId": guildId,
        isActive: true,
      })
        .select("_id")
        .lean();
      return channel ? channel._id.toString() : null;
    }

    // Direct message resolution with strict tenant isolation
    const authorId = messageData?.author?.id ? String(messageData.author.id) : "";
    if (!authorId) return null;

    const activeChannels = (await Channel.find({
      type: "discord",
      isActive: true,
    })
      .select("_id organizationId config.discord.guildId config.discord.botToken")
      .lean()) as Array<{
      _id: any;
      organizationId: any;
      config?: { discord?: { guildId?: string; botToken?: string } };
    }>;

    if (activeChannels.length === 0) return null;
    if (activeChannels.length === 1) {
      return activeChannels[0]._id.toString();
    }

    const activeById = new Set(activeChannels.map((c) => c._id.toString()));
    const recentConv = await Conversation.findOne({
      channel: "discord_channel",
      "metadata.discordUserId": authorId,
      status: { $in: ["open", "pending"] },
    })
      .sort({ updatedAt: -1 })
      .select("channelId")
      .lean();

    if (recentConv?.channelId && activeById.has(recentConv.channelId.toString())) {
      return recentConv.channelId.toString();
    }

    // Disambiguate by guild membership: only route if the user belongs to exactly 1 connected server
    const matchedChannelIds: string[] = [];
    for (const ch of activeChannels) {
      const chGuildId = ch.config?.discord?.guildId;
      if (!chGuildId) continue;

      let token = this.resolveBotToken();
      if (ch.config?.discord?.botToken) {
        try {
          token = decryptChannelCredential(ch.config.discord.botToken);
        } catch {
          // Fallback to configured token
        }
      }
      if (!token) continue;

      const member = await isDiscordUserInGuild(token, chGuildId, authorId);
      if (member) {
        matchedChannelIds.push(ch._id.toString());
        if (matchedChannelIds.length > 1) {
          logger.warn("[DiscordGateway] Ambiguous DM across multiple connected Discord servers", {
            authorId,
          });
          return null;
        }
      }
    }

    return matchedChannelIds.length === 1 ? matchedChannelIds[0] : null;
  }

  async startIfActive(): Promise<void> {
    if (!this.resolveBotToken()) return;
    const hasActive = await Channel.exists({ type: "discord", isActive: true });
    if (hasActive) {
      this.stopped = false;
      await this.connect();
    }
  }

  async ensureConnected(): Promise<void> {
    this.stopped = false;
    await this.connect();
  }

  async disconnectIfNoActiveChannels(): Promise<void> {
    const hasActive = await Channel.exists({ type: "discord", isActive: true });
    if (!hasActive) {
      this.shutdown();
    }
  }

  shutdown(): void {
    this.stopped = true;
    this.clearHeartbeatTimers();
    this.clearReconnectTimer();
    if (this.ws) {
      try {
        this.ws.close(1000, "Server shutting down");
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }
}

export const discordGatewayManager = new DiscordGatewayManager();
