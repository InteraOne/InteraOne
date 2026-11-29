import { ThreadParticipation } from "./participation";
import logger from "@shared/core/logger";
import { Organization } from "@shared/models/Organization";
import { enqueueRawEmail } from "@shared/queues/email.queue";
import { portalUrl } from "./domains";
import { Message } from "@shared/models";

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
      .select("name slug")
      .lean();
    if (!org) return;

    const base = await portalUrl(thread.organizationId, org.slug);
    const url = new URL(
      base.includes(`/threads/${encodeURIComponent(org.slug)}`)
        ? `${base.replace(/\/$/, "")}/thread/${thread._id}`
        : `/thread/${thread._id}`,
      base,
    );
    const message = {
      reply: "There’s a new reply to your thread.",
      status: "The status of your thread has changed.",
      handoff: "Your thread is with the support team.",
      roadmap: "The roadmap status of a thread you follow has changed.",
      solution: "An answer was accepted in a thread you follow.",
      release: "A feature you follow has been released.",
    }[event];
    const subject = `${org.name.replace(/[\r\n]/g, " ")} Threads update`;
    for (const email of recipients)
      await enqueueRawEmail(
        email,
        subject,
        `<p>${message}</p><p><a href="${url.href.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">Open your thread</a></p>`,
        `${message}\n\n${url.href}`,
      );
  } catch (error) {
    logger.error("Could not send Threads update", {
      error,
      conversationId: String(thread._id),
    });
  }
}
