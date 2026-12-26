import { createHmac, timingSafeEqual } from "crypto";
import logger from "@shared/core/logger";
import config from "@shared/infra/config";
import {
  Conversation,
  Message,
  Organization,
  ThreadParticipation,
} from "@shared/models";
import { enqueueRawEmail } from "@shared/queues/email.queue";
import { portalUrl } from "./threads-domain.service";
import { buildThreadUpdateEmail } from "./threads-email-templates";
import { formatPublicLogo } from "./threads.service";

function signUnsubscribePayload(payload: string): string {
  const secret = config.jwt.secret || "interaone-threads-unsubscribe";
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createUnsubscribeToken(
  organizationId: string,
  threadId: string,
  email: string,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      o: organizationId,
      t: threadId,
      e: email.toLowerCase(),
    }),
  ).toString("base64url");
  const sig = signUnsubscribePayload(payload);
  return `${payload}.${sig}`;
}

export async function unsubscribeFromThreadEmail(
  token: unknown,
): Promise<boolean> {
  if (typeof token !== "string" || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;

  const expected = signUnsubscribePayload(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { o?: string; t?: string; e?: string };
    if (!decoded.o || !decoded.t || !decoded.e) return false;

    const email = decoded.e.toLowerCase();
    await Promise.all([
      ThreadParticipation.updateMany(
        {
          organizationId: decoded.o,
          conversationId: decoded.t,
          notificationEmail: email,
        },
        { $set: { following: false } },
      ),
      Conversation.updateOne(
        {
          _id: decoded.t,
          organizationId: decoded.o,
          channel: "threads",
          "metadata.thread.notificationEmail": email,
        },
        { $set: { "metadata.thread.ownerUnsubscribed": true } },
        { timestamps: false },
      ),
    ]);
    return true;
  } catch {
    return false;
  }
}

type ThreadUpdate = {
  _id: unknown;
  organizationId: unknown;
  channel?: string;
  metadata: Record<string, any>;
};

export async function recordThreadActivity(
  thread: ThreadUpdate,
  activityType: "status" | "roadmap" | "solution" | "release" | "merged",
  details: {
    status?: string;
    progress?: string;
    replyId?: string;
    actorOwner?: string;
    releaseId?: string;
    releaseTitle?: string;
    targetThreadId?: string;
    targetThreadTitle?: string;
    sourceThreadId?: string;
    sourceThreadTitle?: string;
  },
) {
  if (thread.channel !== "threads") return;
  await Message.create({
    organizationId: thread.organizationId,
    conversationId: thread._id,
    senderId: details.actorOwner || "system",
    type: "system",
    content:
      activityType === "merged"
        ? details.targetThreadTitle
          ? `Merged into "${details.targetThreadTitle}"`
          : details.sourceThreadTitle
            ? `Merged duplicate thread "${details.sourceThreadTitle}"`
            : "Thread merged"
        : activityType === "release"
          ? "A linked feature was released"
          : activityType === "solution"
            ? "A solution was accepted"
            : activityType === "roadmap"
              ? "Roadmap status changed"
              : "Thread status changed",
    metadata: { source: "threads_activity", activityType, ...details },
  });
}

export async function notifyThreadOwner(
  thread: ThreadUpdate,
  event: "reply" | "status" | "handoff" | "roadmap" | "solution" | "release",
  excludeEmail?: string,
) {
  if (thread.channel !== "threads") return;
  const recipient = thread.metadata?.thread?.notificationEmail;
  const ownerUnsubscribed = thread.metadata?.thread?.ownerUnsubscribed === true;
  const followers = await ThreadParticipation.find({
    organizationId: thread.organizationId,
    conversationId: thread._id,
    following: true,
  })
    .select("notificationEmail")
    .lean();
  const recipients = new Set<string>(
    typeof recipient === "string" && !ownerUnsubscribed ? [recipient] : [],
  );
  if (thread.metadata?.thread?.public === true)
    for (const follower of followers)
      if (follower.notificationEmail)
        recipients.add(follower.notificationEmail);
  if (excludeEmail) recipients.delete(excludeEmail);
  if (!recipients.size) return;
  try {
    const org = await Organization.findOne({
      _id: thread.organizationId,
      isActive: true,
      threadsEnabled: true,
    })
      .select("name slug threadsTitle threadsAccent threadsLogoUrl threadsLogoKey")
      .lean();
    if (!org) return;

    const base = await portalUrl(thread.organizationId, org.slug);
    const url = new URL(
      base.includes(`/threads/${encodeURIComponent(org.slug)}`)
        ? `${base.replace(/\/$/, "")}/thread/${thread._id}`
        : `/thread/${thread._id}`,
      base,
    );
    const threadMeta = thread.metadata?.thread || {};
    for (const email of recipients) {
      const unsubscribeToken = createUnsubscribeToken(
        String(thread.organizationId),
        String(thread._id),
        email,
      );
      const unsubscribeUrl = `${config.app.apiUrl}/api/v1/threads/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
      const built = buildThreadUpdateEmail({
        event,
        portalName: org.threadsTitle || org.name,
        threadId: String(thread._id),
        threadUrl: url.href,
        threadTitle:
          typeof threadMeta.title === "string" ? threadMeta.title : undefined,
        category:
          typeof threadMeta.category === "string"
            ? threadMeta.category
            : undefined,
        status:
          typeof threadMeta.status === "string" ? threadMeta.status : undefined,
        progress:
          typeof threadMeta.progress === "string"
            ? threadMeta.progress
            : undefined,
        accent: org.threadsAccent,
        logoUrl: formatPublicLogo(org),
        unsubscribeUrl,
      });
      await enqueueRawEmail(email, built.subject, built.html, built.text);
    }
  } catch (error) {
    logger.error("Could not send Threads update", {
      error,
      conversationId: String(thread._id),
    });
  }
}
