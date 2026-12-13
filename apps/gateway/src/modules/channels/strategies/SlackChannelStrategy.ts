import { createHmac, timingSafeEqual } from "node:crypto";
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
import logger from "@shared/core/logger";
import { parseSlackMrkdwn } from "@shared/utils/markdown";
import {
  SLACK_API_BASE,
  SLACK_DEDUP_TTL_SECONDS,
  SLACK_OAUTH_AUTHORIZE_URL,
  SLACK_SIGNATURE_MAX_AGE_SECONDS,
  SLACK_USER_CACHE_TTL_SECONDS,
} from "../channels.constants";

const ALLOWED_MESSAGE_SUBTYPES = new Set<string | undefined>([
  undefined,
  "",
  "file_share",
  "me_message",
  "thread_broadcast",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanIncomingSlackText(rawText: string, botUserId?: string): string {
  let text = rawText || "";

  if (botUserId) {
    const botMentionPattern = new RegExp(
      `<@${escapeRegex(botUserId)}(?:\\|[^>]+)?>`,
      "g",
    );
    text = text.replace(botMentionPattern, "");
  }

  // Convert Slack link formatting <https://example.com|label> or <https://example.com>
  text = text.replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/g, "$2 ($1)");
  text = text.replace(/<(https?:\/\/[^>]+)>/g, "$1");

  // Unescape standard Slack text entities
  text = text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

  return text.trim();
}

export interface SlackSignatureVerificationInput {
  signingSecret?: string;
  timestampHeader?: string;
  signatureHeader?: string;
  rawBody?: string;
  nowSeconds?: number;
}

/**
 * Verifies Slack Events API request signature per:
 * https://api.slack.com/authentication/verifying-requests-from-slack
 */
export function verifySlackSignature(
  input: SlackSignatureVerificationInput,
): { valid: boolean; reason?: string } {
  const {
    signingSecret,
    timestampHeader,
    signatureHeader,
    rawBody,
    nowSeconds = Math.floor(Date.now() / 1000),
  } = input;

  if (!signingSecret) {
    return { valid: false, reason: "Slack signing secret is not configured" };
  }
  if (!timestampHeader || !signatureHeader) {
    return { valid: false, reason: "Missing Slack signature headers" };
  }
  if (typeof rawBody !== "string") {
    return { valid: false, reason: "Missing raw request body" };
  }

  const timestamp = Number(timestampHeader);
  if (!Number.isInteger(timestamp) || timestamp <= 0) {
    return { valid: false, reason: "Invalid Slack request timestamp" };
  }

  if (Math.abs(nowSeconds - timestamp) > SLACK_SIGNATURE_MAX_AGE_SECONDS) {
    return { valid: false, reason: "Slack request timestamp expired" };
  }

  const baseString = `v0:${timestampHeader}:${rawBody}`;
  const expected =
    "v0=" +
    createHmac("sha256", signingSecret).update(baseString, "utf8").digest("hex");

  const sigBuf = Buffer.from(signatureHeader, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");

  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: "Invalid Slack signature" };
  }

  return { valid: true };
}

export interface SlackOAuthTokenResponse {
  ok: boolean;
  error?: string;
  app_id?: string;
  access_token?: string;
  token_type?: string;
  scope?: string;
  bot_user_id?: string;
  team?: {
    id?: string;
    name?: string;
  };
  authed_user?: {
    id?: string;
  };
}

export function buildSlackOAuthAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  scopes: string[];
  state: string;
}): string {
  const url = new URL(SLACK_OAUTH_AUTHORIZE_URL);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("scope", params.scopes.join(","));
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeSlackOAuthCode(params: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}): Promise<SlackOAuthTokenResponse> {
  const body = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    code: params.code,
    redirect_uri: params.redirectUri,
  });

  const res = await fetch(`${SLACK_API_BASE}/oauth.v2.access`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Slack OAuth token exchange failed with HTTP ${res.status}`);
  }

  const data = (await res.json()) as SlackOAuthTokenResponse;
  if (!data.ok || !data.access_token || !data.team?.id || !data.bot_user_id) {
    throw new Error(data.error || "Slack OAuth response missing required workspace credentials");
  }

  return data;
}

async function slackApiPost<T = any>(
  method: string,
  botToken: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch(`${SLACK_API_BASE}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${botToken}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Slack API ${method} failed with HTTP ${res.status}`);
  }

  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!data.ok) {
    throw new Error(data.error || `Slack API ${method} returned ok=false`);
  }

  return data;
}

async function claimDedupKey(key: string): Promise<boolean> {
  try {
    if (redisClient?.isReady) {
      const claimed = await redisClient.set(key, "1", {
        NX: true,
        EX: SLACK_DEDUP_TTL_SECONDS,
      });
      return claimed === "OK";
    }
  } catch (err: any) {
    logger.warn("[SlackChannelStrategy] Redis dedup check failed", {
      key,
      error: err?.message,
    });
  }
  return true;
}

async function fetchSlackUserProfile(
  teamId: string,
  slackUserId: string,
  botToken: string,
): Promise<{ name: string; email?: string }> {
  const cacheKey = `slack:user:${teamId}:${slackUserId}`;

  try {
    if (redisClient?.isReady) {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as { name: string; email?: string };
      }
    }
  } catch {
    // Ignore cache read error
  }

  try {
    const url = new URL(`${SLACK_API_BASE}/users.info`);
    url.searchParams.set("user", slackUserId);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${botToken}` },
    });

    if (res.ok) {
      const data = (await res.json()) as any;
      if (data.ok && data.user) {
        const profile = {
          name:
            data.user.profile?.display_name?.trim() ||
            data.user.profile?.real_name?.trim() ||
            data.user.real_name?.trim() ||
            data.user.name?.trim() ||
            slackUserId,
          ...(data.user.profile?.email
            ? { email: String(data.user.profile.email).trim().toLowerCase() }
            : {}),
        };

        try {
          if (redisClient?.isReady) {
            await redisClient.setEx(
              cacheKey,
              SLACK_USER_CACHE_TTL_SECONDS,
              JSON.stringify(profile),
            );
          }
        } catch {
          // Ignore cache write error
        }

        return profile;
      }
    }
  } catch (err: any) {
    logger.debug("[SlackChannelStrategy] users.info lookup failed", {
      slackUserId,
      error: err?.message,
    });
  }

  return { name: slackUserId };
}

/**
 * Concrete Strategy for the native Slack channel (OAuth v2 + Events API + Web API).
 */
export class SlackChannelStrategy implements IChannelStrategy {
  readonly type = "slack" as const;

  private decryptBotToken(encryptedToken: string): string {
    return decryptChannelCredential(encryptedToken);
  }

  // ─── Provision ─────────────────────────────────────────────────────────────

  async provision(
    channelId: string,
    channelConfig: IChannelConfig,
  ): Promise<ProvisionResult> {
    const slackCfg = channelConfig.slack;
    if (!slackCfg?.botToken) {
      return {
        success: false,
        updatedConfig: channelConfig,
        error: "Missing Slack bot token",
      };
    }

    try {
      const botToken = this.decryptBotToken(slackCfg.botToken);
      const authRes = await slackApiPost<{
        team_id?: string;
        team?: string;
        user_id?: string;
      }>("auth.test", botToken);

      const updatedConfig: IChannelConfig = {
        ...channelConfig,
        slack: {
          ...slackCfg,
          teamId: authRes.team_id || slackCfg.teamId,
          teamName: authRes.team || slackCfg.teamName,
          botUserId: authRes.user_id || slackCfg.botUserId,
          verificationStatus: "verified",
          lastVerifiedAt: new Date(),
        },
      };

      return { success: true, updatedConfig };
    } catch (err: any) {
      logger.error("[SlackChannelStrategy] Provision failed", {
        channelId,
        error: err?.message,
      });
      return {
        success: false,
        updatedConfig: channelConfig,
        error: err?.message || "Failed to verify Slack workspace credentials",
      };
    }
  }

  // ─── Verify ────────────────────────────────────────────────────────────────

  async checkVerification(
    _channelId: string,
    channelConfig: IChannelConfig,
  ): Promise<VerificationResult> {
    const slackCfg = channelConfig.slack;
    if (!slackCfg?.botToken) {
      return {
        success: false,
        status: "failed",
        error: "Slack workspace is not connected",
      };
    }

    try {
      const botToken = this.decryptBotToken(slackCfg.botToken);
      const authRes = await slackApiPost<{
        team_id?: string;
        team?: string;
        user_id?: string;
      }>("auth.test", botToken);

      return {
        success: true,
        status: "verified",
        updatedConfig: {
          slack: {
            ...slackCfg,
            teamId: authRes.team_id || slackCfg.teamId,
            teamName: authRes.team || slackCfg.teamName,
            botUserId: authRes.user_id || slackCfg.botUserId,
            verificationStatus: "verified",
            lastVerifiedAt: new Date(),
          },
        },
      };
    } catch (err: any) {
      logger.error("[SlackChannelStrategy] Verification check failed", {
        error: err?.message,
      });
      return {
        success: false,
        status: "failed",
        updatedConfig: {
          slack: {
            ...slackCfg,
            verificationStatus: "failed",
          },
        },
        error: err?.message || "Slack bot token is invalid or revoked",
      };
    }
  }

  // ─── Send ──────────────────────────────────────────────────────────────────

  async send(input: SendMessageInput): Promise<SendResult> {
    const slackCfg = input.channelConfig.slack;
    if (!slackCfg?.botToken) {
      return { success: false, error: "No Slack configuration found on channel" };
    }

    try {
      const botToken = this.decryptBotToken(slackCfg.botToken);

      const cleanedBody = input.body
        .replace(/<interaone-button\s+action="([^"]+)">([^<]+)<\/interaone-button>/gi, "")
        .replace(/<interaone-radio\s+name="[^"]+"\s+options="([^"]+)"\s*\/?>/gi, "")
        .replace(/<interaone-input\s+name="([^"]+)"\s+placeholder="([^"]+)"\s*\/?>/gi, "")
        .replace(/<\/?interaone-form[^>]*>/gi, "")
        .trim();

      const formattedText = parseSlackMrkdwn(cleanedBody);
      if (!formattedText) {
        return { success: false, error: "Cannot send an empty Slack message" };
      }

      const payload: Record<string, unknown> = {
        channel: input.to,
        text: formattedText,
        mrkdwn: true,
      };
      if (input.threadTs) {
        payload.thread_ts = input.threadTs;
      }

      const data = await slackApiPost<{ ts?: string }>(
        "chat.postMessage",
        botToken,
        payload,
      );

      return { success: true, messageId: data.ts };
    } catch (err: any) {
      logger.error("[SlackChannelStrategy] Send failed", { error: err?.message });
      return {
        success: false,
        error: err?.message || "Failed to send Slack message",
      };
    }
  }

  // ─── Inbound ───────────────────────────────────────────────────────────────

  async handleInbound(payload: InboundPayload): Promise<InboundResult> {
    try {
      const data = payload.raw as any;
      if (!data || data.type !== "event_callback" || !data.event) {
        return { success: true };
      }

      const channel = await Channel.findById(payload.channelId).lean();
      if (!channel || !channel.isActive || channel.type !== "slack" || !channel.config?.slack) {
        logger.warn("[SlackChannelStrategy] Inbound: channel not found or inactive", {
          channelId: payload.channelId,
        });
        return { success: false, error: "Channel not found or inactive" };
      }

      const slackCfg = channel.config.slack;
      const organizationId = channel.organizationId;
      const teamId = String(data.team_id || slackCfg.teamId || "");

      if (slackCfg.teamId && teamId && teamId !== slackCfg.teamId) {
        logger.warn("[SlackChannelStrategy] Workspace team_id mismatch", {
          channelId: payload.channelId,
          expectedTeamId: slackCfg.teamId,
          receivedTeamId: teamId,
        });
        return { success: false, error: "Slack workspace mismatch" };
      }

      const event = data.event as Record<string, any>;
      const eventId = data.event_id ? String(data.event_id) : "";

      // Handle app uninstall / token revocation events gracefully
      if (
        event.type === "app_uninstalled" ||
        (event.type === "tokens_revoked" &&
          Array.isArray(event.tokens?.bot) &&
          event.tokens.bot.includes(slackCfg.botUserId))
      ) {
        await Channel.updateOne(
          { _id: channel._id, organizationId },
          {
            $set: {
              isActive: false,
              "config.slack.verificationStatus": "failed",
            },
          },
        );
        logger.info("[SlackChannelStrategy] Marked Slack channel disconnected due to app revocation", {
          channelId: payload.channelId,
          teamId,
          eventType: event.type,
        });
        return { success: true };
      }

      if (event.type !== "app_mention" && event.type !== "message") {
        return { success: true };
      }

      // Ignore bot messages (including our own replies) and unsupported subtypes
      if (
        event.bot_id ||
        event.subtype === "bot_message" ||
        (slackCfg.botUserId && event.user === slackCfg.botUserId) ||
        !ALLOWED_MESSAGE_SUBTYPES.has(event.subtype)
      ) {
        return { success: true };
      }

      const slackChannelId = event.channel ? String(event.channel) : "";
      const slackUserId = event.user ? String(event.user) : "";
      const messageTs = event.ts ? String(event.ts) : "";
      const channelType = event.channel_type ? String(event.channel_type) : "";
      const rawText = typeof event.text === "string" ? event.text : "";

      if (!slackChannelId || !slackUserId || !messageTs) {
        return { success: true };
      }

      const botMentionPattern = slackCfg.botUserId
        ? new RegExp(`<@${escapeRegex(slackCfg.botUserId)}(?:\\|[^>]+)?>`)
        : null;
      const isAppMention =
        event.type === "app_mention" ||
        Boolean(botMentionPattern && botMentionPattern.test(rawText));

      let cleanedText = cleanIncomingSlackText(rawText, slackCfg.botUserId);
      if (isAppMention && !cleanedText) {
        cleanedText = "Hello";
      }
      if (!cleanedText) {
        return { success: true };
      }

      const isDirectMessage =
        channelType === "im" ||
        channelType === "mpim" ||
        slackChannelId.startsWith("D");
      const hasParentThread = Boolean(event.thread_ts && event.thread_ts !== messageTs);
      const threadTs = isDirectMessage
        ? hasParentThread
          ? String(event.thread_ts)
          : undefined
        : String(event.thread_ts || messageTs);

      const sessionId = threadTs
        ? `slack-${teamId}-${slackChannelId}-${threadTs}`
        : `slack-${teamId}-${slackChannelId}`;

      // Look up active conversation for this Slack thread/DM
      let conversation = await Conversation.findOne({
        organizationId,
        sessionId,
        status: { $in: ["open", "pending"] },
        $or: [
          { channel: "slack_channel", channelId: payload.channelId },
          {
            "metadata.channel": "slack_channel",
            "metadata.channelId": payload.channelId,
          },
        ],
      });

      // In channels/groups, only respond to bot @mentions or replies in an active bot thread
      if (!isDirectMessage && !isAppMention && !conversation) {
        return { success: true };
      }

      // Event & message deduplication:
      // 1) Deduplicate Slack webhook retries by event_id
      if (eventId) {
        const claimedEvent = await claimDedupKey(`slack:event:${teamId}:${eventId}`);
        if (!claimedEvent) {
          logger.debug("[SlackChannelStrategy] Duplicate Slack event_id ignored", {
            teamId,
            eventId,
          });
          return { success: true };
        }
      }

      // 2) Deduplicate overlapping app_mention + message events for the same Slack message ts
      const claimedMsg = await claimDedupKey(
        `slack:msg:${teamId}:${slackChannelId}:${messageTs}`,
      );
      if (!claimedMsg) {
        logger.debug("[SlackChannelStrategy] Duplicate Slack message ts ignored", {
          teamId,
          slackChannelId,
          messageTs,
        });
        return { success: true };
      }

      // 3) Database idempotency fallback
      const duplicateInDb = await Message.findOne({
        organizationId,
        "metadata.slackChannelId": slackChannelId,
        "metadata.slackTs": messageTs,
      })
        .select("_id")
        .lean();
      if (duplicateInDb) {
        return { success: true };
      }

      const botToken = this.decryptBotToken(slackCfg.botToken);
      const userProfile = await fetchSlackUserProfile(teamId, slackUserId, botToken);

      if (!conversation) {
        const systemId = new Types.ObjectId("000000000000000000000000");

        conversation = await Conversation.create({
          organizationId,
          participants: [],
          subject: isDirectMessage
            ? `Slack DM with ${userProfile.name}`
            : `Slack Thread with ${userProfile.name}`,
          status: "open",
          priority: "medium",
          createdBy: systemId,
          tags: ["slack"],
          channel: "slack_channel",
          channelId: payload.channelId,
          metadata: {
            teamId,
            teamName: slackCfg.teamName,
            slackChannelId,
            ...(threadTs ? { threadTs } : {}),
            slackUserId,
            channelType: channelType || (isDirectMessage ? "im" : "channel"),
            senderName: userProfile.name,
            ...(userProfile.email ? { senderEmail: userProfile.email } : {}),
          },
          sessionId,
        });

        logger.info("[SlackChannelStrategy] Created new conversation for inbound Slack", {
          conversationId: conversation._id.toString(),
          teamId,
          slackChannelId,
          threadTs,
          channelId: payload.channelId,
        });
      }

      const message = await Message.create({
        conversationId: conversation._id,
        organizationId,
        senderId: slackUserId,
        type: "text" as const,
        content: cleanedText,
        metadata: {
          source: "slack_channel",
          channelId: payload.channelId,
          senderName: userProfile.name,
          ...(userProfile.email ? { senderEmail: userProfile.email } : {}),
          slackChannelId,
          slackTs: messageTs,
          ...(threadTs ? { slackThreadTs: threadTs } : {}),
          ...(eventId ? { slackEventId: eventId } : {}),
        },
      });

      return {
        success: true,
        conversationId: conversation._id.toString(),
        messageId: message._id.toString(),
      };
    } catch (err: any) {
      logger.error("[SlackChannelStrategy] handleInbound failed", {
        channelId: payload.channelId,
        error: err?.message,
      });
      return {
        success: false,
        error: err?.message || "Failed to process inbound Slack message",
      };
    }
  }

  // ─── Deprovision ───────────────────────────────────────────────────────────

  async deprovision(channelId: string, channelConfig: IChannelConfig): Promise<void> {
    const slackCfg = channelConfig.slack;
    if (!slackCfg?.botToken) return;

    try {
      const botToken = this.decryptBotToken(slackCfg.botToken);
      logger.info("[SlackChannelStrategy] Revoking Slack bot token...", {
        channelId,
        teamId: slackCfg.teamId,
      });
      await slackApiPost("auth.revoke", botToken);
    } catch (err: any) {
      logger.warn("[SlackChannelStrategy] Failed to revoke Slack bot token", {
        channelId,
        error: err?.message,
      });
    }
  }
}
