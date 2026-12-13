import { Types } from "mongoose";
import {
  IChannelStrategy,
  ProvisionResult,
  VerificationResult,
  SendMessageInput,
  SendResult,
  InboundPayload,
  InboundResult,
} from "../core/IChannelStrategy";
import { IChannelConfig, Channel } from "@shared/models/Channel";
import { Conversation, Message } from "@shared/models";
import { decryptChannelCredential } from "@shared/security/credential-cipher";
import { redisClient } from "@shared/infra/redis";
import config from "@shared/infra/config";
import logger from "@shared/core/logger";
import {
  DISCORD_API_BASE,
  DISCORD_DEDUP_TTL_SECONDS,
  DISCORD_MAX_MESSAGE_LENGTH,
  DISCORD_MAX_RATE_LIMIT_WAIT_MS,
  DISCORD_MEMBER_CACHE_TTL_SECONDS,
  DISCORD_OAUTH_AUTHORIZE_URL,
  DISCORD_USER_AGENT,
} from "../channels.constants";

export { DISCORD_API_BASE };
const ALLOWED_DISCORD_MESSAGE_TYPES = new Set<number | undefined>([
  undefined,
  0, // DEFAULT
  19, // REPLY
]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripInteraOneWidgetTags(body: string): string {
  return (body || "")
    .replace(/<interaone-button\s+action="([^"]+)">([^<]+)<\/interaone-button>/gi, "")
    .replace(/<interaone-radio\s+name="[^"]+"\s+options="([^"]+)"\s*\/?>/gi, "")
    .replace(/<interaone-input\s+name="([^"]+)"\s+placeholder="([^"]+)"\s*\/?>/gi, "")
    .replace(/<\/?interaone-form[^>]*>/gi, "")
    .trim();
}

export function cleanIncomingDiscordText(rawText: string, botUserId?: string): string {
  let text = rawText || "";
  if (botUserId) {
    const botMentionPattern = new RegExp(`<@!?${escapeRegex(botUserId)}>`, "g");
    text = text.replace(botMentionPattern, "");
  }
  return text.trim();
}

export function splitDiscordMessage(
  text: string,
  maxLength = DISCORD_MAX_MESSAGE_LENGTH,
): string[] {
  const normalized = (text || "").trim();
  if (!normalized) return [];
  if (normalized.length <= maxLength) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxLength) {
    const slice = remaining.slice(0, maxLength);
    let splitIdx = slice.lastIndexOf("\n\n");
    if (splitIdx < Math.floor(maxLength * 0.4)) {
      splitIdx = slice.lastIndexOf("\n");
    }
    if (splitIdx < Math.floor(maxLength * 0.4)) {
      splitIdx = slice.lastIndexOf(" ");
    }
    if (splitIdx <= 0) {
      splitIdx = maxLength;
    }

    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }

  return chunks;
}

export interface DiscordOAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  guild?: {
    id: string;
    name: string;
    icon?: string | null;
    permissions?: string;
  };
}

export interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
  bot?: boolean;
  system?: boolean;
}

export interface DiscordGuild {
  id: string;
  name: string;
  icon?: string | null;
}

export function buildDiscordOAuthAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  scopes: string[];
  permissions: string;
  state: string;
}): string {
  const url = new URL(DISCORD_OAUTH_AUTHORIZE_URL);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", params.scopes.join(" "));
  url.searchParams.set("permissions", params.permissions);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function discordApiRequest<T = any>(
  path: string,
  options: {
    method?: "GET" | "POST" | "DELETE";
    authHeader?: string;
    body?: unknown;
    headers?: Record<string, string>;
    attempt?: number;
  } = {},
): Promise<T> {
  const { method = "GET", authHeader, body, headers = {}, attempt = 0 } = options;

  const requestHeaders: Record<string, string> = {
    "User-Agent": DISCORD_USER_AGENT,
    ...headers,
  };
  if (authHeader) {
    requestHeaders.Authorization = authHeader;
  }
  if (body !== undefined && !requestHeaders["Content-Type"]) {
    requestHeaders["Content-Type"] = "application/json";
  }

  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    method,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : typeof body === "string"
          ? body
          : JSON.stringify(body),
  });

  if (res.status === 429 && attempt < 2) {
    let retryAfterMs = 1000;
    try {
      const rateLimitBody = (await res.json()) as { retry_after?: number };
      if (typeof rateLimitBody?.retry_after === "number") {
        retryAfterMs = Math.ceil(rateLimitBody.retry_after * 1000) + 50;
      }
    } catch {
      const retryHeader = res.headers?.get?.("retry-after");
      if (retryHeader && Number.isFinite(Number(retryHeader))) {
        retryAfterMs = Math.ceil(Number(retryHeader) * 1000) + 50;
      }
    }

    await sleep(Math.min(Math.max(retryAfterMs, 100), DISCORD_MAX_RATE_LIMIT_WAIT_MS));
    return discordApiRequest<T>(path, { ...options, attempt: attempt + 1 });
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: any = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const errMsg =
      (parsed && typeof parsed === "object" && (parsed.message || parsed.error_description || parsed.error)) ||
      `Discord API ${method} ${path} failed with HTTP ${res.status}`;
    throw new Error(String(errMsg));
  }

  return parsed as T;
}

export async function exchangeDiscordOAuthCode(params: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}): Promise<DiscordOAuthTokenResponse> {
  const form = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
  });

  const data = await discordApiRequest<DiscordOAuthTokenResponse>("/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });

  if (!data?.access_token) {
    throw new Error("Discord OAuth2 response missing access_token");
  }

  return data;
}

export async function fetchDiscordCurrentBot(botToken: string): Promise<DiscordUser> {
  return discordApiRequest<DiscordUser>("/users/@me", {
    authHeader: `Bot ${botToken}`,
  });
}

export async function fetchDiscordOAuthUser(accessToken: string): Promise<DiscordUser | null> {
  try {
    return await discordApiRequest<DiscordUser>("/users/@me", {
      authHeader: `Bearer ${accessToken}`,
    });
  } catch {
    return null;
  }
}

export async function fetchDiscordGuild(botToken: string, guildId: string): Promise<DiscordGuild> {
  return discordApiRequest<DiscordGuild>(`/guilds/${encodeURIComponent(guildId)}`, {
    authHeader: `Bot ${botToken}`,
  });
}

export async function isDiscordUserInGuild(
  botToken: string,
  guildId: string,
  userId: string,
): Promise<boolean> {
  const cacheKey = `discord:member:${guildId}:${userId}`;
  try {
    if (redisClient?.isReady) {
      const cached = await redisClient.get(cacheKey);
      if (cached === "1") return true;
      if (cached === "0") return false;
    }
  } catch {
    // Ignore cache read error
  }

  let isMember = false;
  try {
    await discordApiRequest(
      `/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`,
      { authHeader: `Bot ${botToken}` },
    );
    isMember = true;
  } catch {
    isMember = false;
  }

  try {
    if (redisClient?.isReady) {
      await redisClient.setEx(
        cacheKey,
        DISCORD_MEMBER_CACHE_TTL_SECONDS,
        isMember ? "1" : "0",
      );
    }
  } catch {
    // Ignore cache write error
  }

  return isMember;
}

async function claimDedupKey(key: string): Promise<boolean> {
  try {
    if (redisClient?.isReady) {
      const claimed = await redisClient.set(key, "1", {
        NX: true,
        EX: DISCORD_DEDUP_TTL_SECONDS,
      });
      return claimed === "OK";
    }
  } catch (err: any) {
    logger.warn("[DiscordChannelStrategy] Redis dedup check failed", {
      key,
      error: err?.message,
    });
  }
  return true;
}

/**
 * Concrete Strategy for the native Discord channel (OAuth2 + Gateway + REST API).
 */
export class DiscordChannelStrategy implements IChannelStrategy {
  readonly type = "discord" as const;

  private resolveBotToken(encryptedToken?: string): string {
    if (encryptedToken) {
      return decryptChannelCredential(encryptedToken);
    }
    if (config.discord?.botToken) {
      return config.discord.botToken;
    }
    throw new Error("Discord bot token is not configured");
  }

  // ─── Provision ─────────────────────────────────────────────────────────────

  async provision(
    channelId: string,
    channelConfig: IChannelConfig,
  ): Promise<ProvisionResult> {
    const discordCfg = channelConfig.discord;
    if (!discordCfg?.guildId) {
      return {
        success: false,
        updatedConfig: channelConfig,
        error: "Missing Discord guildId",
      };
    }

    try {
      const botToken = this.resolveBotToken(discordCfg.botToken);
      const [botUser, guild] = await Promise.all([
        fetchDiscordCurrentBot(botToken),
        fetchDiscordGuild(botToken, discordCfg.guildId),
      ]);

      return {
        success: true,
        updatedConfig: {
          ...channelConfig,
          discord: {
            ...discordCfg,
            guildId: guild.id || discordCfg.guildId,
            guildName: guild.name || discordCfg.guildName,
            guildIcon: guild.icon ?? discordCfg.guildIcon,
            botUserId: botUser.id || discordCfg.botUserId,
            botUsername: botUser.username || discordCfg.botUsername,
            verificationStatus: "verified",
            lastVerifiedAt: new Date(),
          },
        },
      };
    } catch (err: any) {
      logger.error("[DiscordChannelStrategy] Provision failed", {
        channelId,
        error: err?.message,
      });
      return {
        success: false,
        updatedConfig: channelConfig,
        error: err?.message || "Failed to verify Discord server connection",
      };
    }
  }

  // ─── Verify ────────────────────────────────────────────────────────────────

  async checkVerification(
    _channelId: string,
    channelConfig: IChannelConfig,
  ): Promise<VerificationResult> {
    const discordCfg = channelConfig.discord;
    if (!discordCfg?.guildId) {
      return {
        success: false,
        status: "failed",
        error: "Discord server is not connected",
      };
    }

    try {
      const botToken = this.resolveBotToken(discordCfg.botToken);
      const [botUser, guild] = await Promise.all([
        fetchDiscordCurrentBot(botToken),
        fetchDiscordGuild(botToken, discordCfg.guildId),
      ]);

      return {
        success: true,
        status: "verified",
        updatedConfig: {
          discord: {
            ...discordCfg,
            guildId: guild.id || discordCfg.guildId,
            guildName: guild.name || discordCfg.guildName,
            guildIcon: guild.icon ?? discordCfg.guildIcon,
            botUserId: botUser.id || discordCfg.botUserId,
            botUsername: botUser.username || discordCfg.botUsername,
            verificationStatus: "verified",
            lastVerifiedAt: new Date(),
          },
        },
      };
    } catch (err: any) {
      logger.error("[DiscordChannelStrategy] Verification check failed", {
        error: err?.message,
      });
      return {
        success: false,
        status: "failed",
        updatedConfig: {
          discord: {
            ...discordCfg,
            verificationStatus: "failed",
          },
        },
        error: err?.message || "Discord bot is disconnected or lacks server access",
      };
    }
  }

  // ─── Send ──────────────────────────────────────────────────────────────────

  async send(input: SendMessageInput): Promise<SendResult> {
    const discordCfg = input.channelConfig.discord;
    if (!discordCfg) {
      return { success: false, error: "No Discord configuration found on channel" };
    }

    try {
      const botToken = this.resolveBotToken(discordCfg.botToken);
      const cleanedBody = stripInteraOneWidgetTags(input.body);
      const chunks = splitDiscordMessage(cleanedBody);

      if (chunks.length === 0) {
        return { success: false, error: "Cannot send an empty Discord message" };
      }

      let lastMessageId: string | undefined;
      for (let i = 0; i < chunks.length; i++) {
        const payload: Record<string, unknown> = {
          content: chunks[i],
        };
        if (i === 0 && input.messageReferenceId) {
          payload.message_reference = {
            message_id: input.messageReferenceId,
            fail_if_not_exists: false,
          };
        }

        const sent = await discordApiRequest<{ id?: string }>(
          `/channels/${encodeURIComponent(input.to)}/messages`,
          {
            method: "POST",
            authHeader: `Bot ${botToken}`,
            body: payload,
          },
        );
        if (sent?.id) {
          lastMessageId = sent.id;
        }
      }

      return { success: true, messageId: lastMessageId };
    } catch (err: any) {
      logger.error("[DiscordChannelStrategy] Send failed", { error: err?.message });
      return {
        success: false,
        error: err?.message || "Failed to send Discord message",
      };
    }
  }

  // ─── Inbound ───────────────────────────────────────────────────────────────

  async handleInbound(payload: InboundPayload): Promise<InboundResult> {
    try {
      const data = payload.raw as Record<string, any> | null;
      if (!data || !data.id || !data.channel_id || !data.author) {
        return { success: true };
      }

      const channel = await Channel.findById(payload.channelId).lean();
      if (!channel || !channel.isActive || channel.type !== "discord" || !channel.config?.discord) {
        logger.warn("[DiscordChannelStrategy] Inbound: channel not found or inactive", {
          channelId: payload.channelId,
        });
        return { success: false, error: "Channel not found or inactive" };
      }

      const discordCfg = channel.config.discord;
      const organizationId = channel.organizationId;
      const guildId = data.guild_id ? String(data.guild_id) : "";

      if (guildId && discordCfg.guildId && guildId !== discordCfg.guildId) {
        logger.warn("[DiscordChannelStrategy] Guild ID mismatch", {
          channelId: payload.channelId,
          expectedGuildId: discordCfg.guildId,
          receivedGuildId: guildId,
        });
        return { success: false, error: "Discord server mismatch" };
      }

      // Bot-loop prevention and unsupported message filtering
      if (
        data.author.bot === true ||
        data.author.system === true ||
        Boolean(data.webhook_id) ||
        (discordCfg.botUserId && String(data.author.id) === discordCfg.botUserId) ||
        !ALLOWED_DISCORD_MESSAGE_TYPES.has(data.type)
      ) {
        return { success: true };
      }

      const messageId = String(data.id);
      const discordChannelId = String(data.channel_id);
      const authorId = String(data.author.id);
      const rawText = typeof data.content === "string" ? data.content : "";

      const mentionRegex = discordCfg.botUserId
        ? new RegExp(`<@!?${escapeRegex(discordCfg.botUserId)}>`)
        : null;
      const isMentioned = Boolean(
        (mentionRegex && mentionRegex.test(rawText)) ||
        (Array.isArray(data.mentions) &&
          discordCfg.botUserId &&
          data.mentions.some((m: any) => String(m?.id) === discordCfg.botUserId)),
      );

      let cleanedText = cleanIncomingDiscordText(rawText, discordCfg.botUserId);
      if (isMentioned && !cleanedText) {
        cleanedText = "Hello";
      }
      if (!cleanedText) {
        return { success: true };
      }

      // Event deduplication: Redis atomic NX + MongoDB fallback
      const claimed = await claimDedupKey(`discord:msg:${messageId}`);
      if (!claimed) {
        logger.debug("[DiscordChannelStrategy] Duplicate Discord message ignored", {
          messageId,
        });
        return { success: true };
      }

      const duplicateInDb = await Message.findOne({
        organizationId,
        "metadata.discordMessageId": messageId,
      })
        .select("_id")
        .lean();
      if (duplicateInDb) {
        return { success: true };
      }

      const isDirectMessage = !guildId;
      const resolvedGuildId = guildId || discordCfg.guildId;
      const sessionId = isDirectMessage
        ? `discord-${resolvedGuildId}-dm-${authorId}`
        : `discord-${resolvedGuildId}-${discordChannelId}-${authorId}`;

      const senderName =
        data.member?.nick?.trim() ||
        data.author.global_name?.trim() ||
        data.author.username?.trim() ||
        authorId;

      let conversation = await Conversation.findOne({
        organizationId,
        sessionId,
        status: { $in: ["open", "pending"] },
        $or: [
          { channel: "discord_channel", channelId: payload.channelId },
          {
            "metadata.channel": "discord_channel",
            "metadata.channelId": payload.channelId,
          },
        ],
      });

      if (!conversation) {
        const systemId = new Types.ObjectId("000000000000000000000000");

        conversation = await Conversation.create({
          organizationId,
          participants: [],
          subject: isDirectMessage
            ? `Discord DM with ${senderName}`
            : `Discord Chat with ${senderName}`,
          status: "open",
          priority: "medium",
          createdBy: systemId,
          tags: ["discord"],
          channel: "discord_channel",
          channelId: payload.channelId,
          metadata: {
            guildId: resolvedGuildId,
            guildName: discordCfg.guildName,
            discordChannelId,
            discordUserId: authorId,
            isDirectMessage,
            senderName,
            lastInboundMessageId: messageId,
          },
          sessionId,
        });

        logger.info("[DiscordChannelStrategy] Created new conversation for inbound Discord", {
          conversationId: conversation._id.toString(),
          guildId: resolvedGuildId,
          discordChannelId,
          isDirectMessage,
          channelId: payload.channelId,
        });
      } else {
        await Conversation.updateOne(
          { _id: conversation._id },
          {
            $set: {
              "metadata.lastInboundMessageId": messageId,
              "metadata.discordChannelId": discordChannelId,
              "metadata.senderName": senderName,
            },
          },
        );
      }

      const message = await Message.create({
        conversationId: conversation._id,
        organizationId,
        senderId: authorId,
        type: "text" as const,
        content: cleanedText,
        metadata: {
          source: "discord_channel",
          channelId: payload.channelId,
          senderName,
          discordChannelId,
          discordMessageId: messageId,
          ...(guildId ? { discordGuildId: guildId } : {}),
        },
      });

      return {
        success: true,
        conversationId: conversation._id.toString(),
        messageId: message._id.toString(),
      };
    } catch (err: any) {
      logger.error("[DiscordChannelStrategy] handleInbound failed", {
        channelId: payload.channelId,
        error: err?.message,
      });
      return {
        success: false,
        error: err?.message || "Failed to process inbound Discord message",
      };
    }
  }

  // ─── Deprovision ───────────────────────────────────────────────────────────

  async deprovision(channelId: string, channelConfig: IChannelConfig): Promise<void> {
    const discordCfg = channelConfig.discord;
    if (!discordCfg?.guildId) return;

    try {
      const botToken = this.resolveBotToken(discordCfg.botToken);
      logger.info("[DiscordChannelStrategy] Leaving Discord guild...", {
        channelId,
        guildId: discordCfg.guildId,
      });
      await discordApiRequest(
        `/users/@me/guilds/${encodeURIComponent(discordCfg.guildId)}`,
        {
          method: "DELETE",
          authHeader: `Bot ${botToken}`,
        },
      );
    } catch (err: any) {
      logger.warn("[DiscordChannelStrategy] Failed to leave Discord guild cleanly", {
        channelId,
        guildId: discordCfg.guildId,
        error: err?.message,
      });
    }
  }
}
