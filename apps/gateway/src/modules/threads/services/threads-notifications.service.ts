import logger from "@shared/core/logger";
import { Message, Organization, ThreadParticipation } from "@shared/models";
import { enqueueRawEmail } from "@shared/queues/email.queue";
import { portalUrl } from "./threads-domain.service";
import { buildThreadUpdateEmail } from "./threads-email-templates";
import { formatPublicLogo } from "./threads.service";

type ThreadUpdate = {
  _id: unknown;
  organizationId: unknown;
  channel?: string;
  metadata: Record<string, any>;
};

export async function recordThreadActivity(
  thread: ThreadUpdate,
  activityType: "status" | "roadmap" | "solution" | "release",
  details: {
    status?: string;
    progress?: string;
    replyId?: string;
    actorOwner?: string;
    releaseId?: string;
    releaseTitle?: string;
  },
) {
  if (thread.channel !== "threads") return;
  await Message.create({
    organizationId: thread.organizationId,
    conversationId: thread._id,
    senderId: details.actorOwner || "system",
    type: "system",
    content:
      activityType === "release"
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
  const followers = await ThreadParticipation.find({
    organizationId: thread.organizationId,
    conversationId: thread._id,
    following: true,
  })
    .select("notificationEmail")
    .lean();
  const recipients = new Set<string>(
    typeof recipient === "string" ? [recipient] : [],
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
    });
    for (const email of recipients)
      await enqueueRawEmail(email, built.subject, built.html, built.text);
  } catch (error) {
    logger.error("Could not send Threads update", {
      error,
      conversationId: String(thread._id),
    });
  }
}
