import { randomUUID } from "crypto";
import { Types } from "mongoose";
import {
  Conversation,
  Message,
  Organization,
  ThreadDomain,
  ThreadParticipation as Participation,
  ThreadRelease,
} from "@shared/models";
import config from "@shared/infra/config";
import { isEmailEnabled } from "@shared/utils/email";
import { AppError } from "@shared/core/errors";
import StorageService from "@modules/storage/storage.service";
import { categories } from "../threads.access";
import {
  domainDto,
  hostedPortalUrl,
  threadDomainTarget,
} from "./threads-domain.service";
import {
  notifyThreadOwner,
  recordThreadActivity,
} from "./threads-notifications.service";
import {
  COMMUNITY_CATEGORIES,
  DEFAULT_THREADS_ACCENT,
  THREAD_PROGRESS_VALUES,
  THREAD_STATUSES,
  THREADS_PAGE_SIZE,
} from "../threads.constants";
import {
  buildSubjectSearchFilter,
  parseThreadObjectId,
  parseThreadPage,
  threadNotFoundError,
  threadsSchema,
} from "../threads.schema";
import {
  buildThreadSummaries,
  buildThreadSummary,
  formatPublicLogo,
  getReleaseDtos,
} from "./threads.service";

const THREAD_VISIBILITIES = ["public", "private"] as const;
const THREAD_FEATURED_KINDS = ["featured", "pinned", "announcement"] as const;

interface UpdateManageThreadInput {
  public?: unknown;
  status?: unknown;
  progress?: unknown;
  featured?: unknown;
  featuredKind?: unknown;
}

class ThreadsManageService {
  async getManagementOverview(
    organizationId: string,
    query: Record<string, unknown>,
  ) {
    const category =
      typeof query.category === "string" ? query.category : "";
    const status = typeof query.status === "string" ? query.status : "";
    const visibility =
      typeof query.visibility === "string" ? query.visibility : "";
    const progress =
      typeof query.progress === "string" ? query.progress : "";
    const escalated =
      query.escalated === "true" || query.escalated === "1";
    const moderation = query.scope === "moderation";
    const featuredScope = query.scope === "featured";

    if (
      category &&
      !categories.includes(category as (typeof categories)[number])
    )
      throw new AppError("Invalid thread category", 400);
    if (status && !(THREAD_STATUSES as readonly string[]).includes(status))
      throw new AppError("Invalid thread status", 400);
    if (
      visibility &&
      !(THREAD_VISIBILITIES as readonly string[]).includes(visibility)
    )
      throw new AppError("Invalid thread visibility", 400);
    if (
      progress &&
      !(THREAD_PROGRESS_VALUES as readonly string[]).includes(progress)
    )
      throw new AppError("Invalid roadmap progress", 400);

    const escalationFilter = {
      status: "open",
      "metadata.thread.category": "support",
      $or: [
        { "metadata.pendingEscalation": true },
        { "metadata.escalatedAt": { $exists: true } },
        { "metadata.humanJoinedAt": { $exists: true } },
      ],
    };

    const baseScope = { organizationId, channel: "threads" };
    const listScope = {
      ...baseScope,
      "metadata.deleted": { $ne: true },
      ...buildSubjectSearchFilter(query.q),
      ...(category ? { "metadata.thread.category": category } : {}),
      ...(status ? { status } : {}),
      ...(visibility
        ? { "metadata.thread.public": visibility === "public" }
        : {}),
      ...(progress
        ? {
          "metadata.thread.category": "feature",
          "metadata.thread.progress": progress,
        }
        : {}),
      ...(escalated ? escalationFilter : {}),
      ...(moderation && !category
        ? {
          "metadata.thread.category": {
            $in: [...COMMUNITY_CATEGORIES],
          },
        }
        : {}),
      ...(featuredScope
        ? {
          "metadata.thread.public": true,
          "metadata.thread.featured": true,
          "metadata.thread.category": {
            $in: [...COMMUNITY_CATEGORIES],
          },
        }
        : {}),
    };

    const requestedPage = parseThreadPage(query.page);
    const orgObjectId = new Types.ObjectId(organizationId);
    const now = new Date();
    const activityWindowDays = 30;
    const activityStart = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - (activityWindowDays - 1),
      ),
    );

    const [
      org,
      domains,
      releases,
      rows,
      resultCount,
      recentRows,
      total,
      open,
      openSupport,
      resolved,
      closed,
      escalations,
      communityActivity,
      hidden,
      featured,
      featureVotes,
      categoryAgg,
      dailyCreatedAgg,
      dailyUpdatedAgg,
    ] = await Promise.all([
      Organization.findById(organizationId)
        .select(
          "name slug logoUrl threadsEnabled threadsAiEnabled threadsTitle threadsAccent threadsLogoUrl threadsLogoKey",
        )
        .lean(),
      ThreadDomain.find({ organizationId }).sort({ createdAt: 1 }).lean(),
      getReleaseDtos(organizationId, false),
      Conversation.find(listScope)
        .sort(
          featuredScope
            ? { "metadata.thread.featuredOrder": 1, updatedAt: -1, _id: -1 }
            : { updatedAt: -1, _id: -1 },
        )
        .skip(requestedPage * THREADS_PAGE_SIZE)
        .limit(THREADS_PAGE_SIZE),
      Conversation.countDocuments(listScope),
      Conversation.find({ ...baseScope, "metadata.deleted": { $ne: true } })
        .sort({ updatedAt: -1, _id: -1 })
        .limit(6),
      Conversation.countDocuments(baseScope),
      Conversation.countDocuments({ ...baseScope, status: "open" }),
      Conversation.countDocuments({
        ...baseScope,
        status: "open",
        "metadata.thread.category": "support",
      }),
      Conversation.countDocuments({ ...baseScope, status: "resolved" }),
      Conversation.countDocuments({ ...baseScope, status: "closed" }),
      Conversation.countDocuments({
        ...baseScope,
        ...escalationFilter,
      }),
      Conversation.countDocuments({
        ...baseScope,
        "metadata.thread.public": true,
        "metadata.thread.category": {
          $in: [...COMMUNITY_CATEGORIES],
        },
      }),
      Conversation.countDocuments({
        ...baseScope,
        "metadata.thread.public": false,
        "metadata.thread.category": {
          $in: [...COMMUNITY_CATEGORIES],
        },
      }),
      Conversation.countDocuments({
        ...baseScope,
        "metadata.deleted": { $ne: true },
        "metadata.thread.public": true,
        "metadata.thread.featured": true,
        "metadata.thread.category": {
          $in: [...COMMUNITY_CATEGORIES],
        },
      }),
      Participation.countDocuments({ organizationId, voted: true }),
      Conversation.aggregate<{ _id: string; count: number }>([
        {
          $match: {
            organizationId: orgObjectId,
            channel: "threads",
            "metadata.deleted": { $ne: true },
          },
        },
        {
          $group: {
            _id: "$metadata.thread.category",
            count: { $sum: 1 },
          },
        },
      ]),
      Conversation.aggregate<{ _id: string; count: number }>([
        {
          $match: {
            organizationId: orgObjectId,
            channel: "threads",
            "metadata.deleted": { $ne: true },
            createdAt: { $gte: activityStart },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
      ]),
      Conversation.aggregate<{ _id: string; count: number }>([
        {
          $match: {
            organizationId: orgObjectId,
            channel: "threads",
            status: "open",
            "metadata.deleted": { $ne: true },
            updatedAt: { $gte: activityStart },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$updatedAt" } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const categoryCounts = {
      support: 0,
      discussion: 0,
      question: 0,
      bug: 0,
      feature: 0,
    };
    for (const row of categoryAgg) {
      if (row._id in categoryCounts) {
        categoryCounts[row._id as keyof typeof categoryCounts] = row.count;
      }
    }

    const createdByDay = new Map(dailyCreatedAgg.map((r) => [r._id, r.count]));
    const updatedByDay = new Map(dailyUpdatedAgg.map((r) => [r._id, r.count]));
    const dailyActivity = Array.from({ length: activityWindowDays }, (_, index) => {
      const day = new Date(activityStart.getTime() + index * 86_400_000);
      const date = day.toISOString().slice(0, 10);
      return {
        date,
        created: createdByDay.get(date) ?? 0,
        active: updatedByDay.get(date) ?? 0,
      };
    });

    const [recentThreads, threads] = await Promise.all([
      buildThreadSummaries(organizationId, recentRows),
      buildThreadSummaries(organizationId, rows),
    ]);

    return {
      slug: org?.slug,
      name: org?.name,
      logoUrl: org ? formatPublicLogo(org) : "",
      logoKey: org?.threadsLogoKey || "",
      organizationLogoUrl: org?.logoUrl,
      title: org?.threadsTitle || "",
      accent: org?.threadsAccent || DEFAULT_THREADS_ACCENT,
      aiEnabled: org?.threadsAiEnabled === true,
      emailAvailable: isEmailEnabled(),
      enabled: org?.threadsEnabled === true,
      hostedUrl: org?.slug ? hostedPortalUrl(org.slug) : "",
      domainConfiguration: {
        available: Boolean(threadDomainTarget()),
        target: threadDomainTarget(),
        tlsMode: config.app.threads.tlsMode,
        mode: config.app.mode,
      },
      domains: domains.map(domainDto),
      overview: {
        total,
        open,
        openSupport,
        resolved,
        closed,
        escalations,
        communityActivity,
        hidden,
        featured,
        featureVotes,
        categoryCounts,
        dailyActivity,
      },
      resultCount,
      recentThreads,
      threads,
      releases,
    };
  }

  async updateSettings(organizationId: string, body: unknown) {
    const { value, error } = threadsSchema.settings.validate(body);
    if (error) {
      throw new AppError("Check your portal settings and try again", 400);
    }
    if (
      config.app.env === "production" &&
      value.logoUrl &&
      !value.logoUrl.startsWith("https://")
    ) {
      throw new AppError("Portal logos must use HTTPS", 400);
    }
    if (
      value.logoKey &&
      !(await StorageService.verifyKeyOwnership(value.logoKey, organizationId))
    ) {
      throw new AppError(
        "The selected logo does not belong to this organization",
        403,
      );
    }

    await Organization.updateOne(
      { _id: organizationId, isActive: true },
      {
        $set: {
          threadsEnabled: value.enabled,
          threadsAiEnabled: value.aiEnabled,
          threadsTitle: value.title,
          threadsLogoUrl: value.logoUrl,
          threadsAccent: value.accent,
          ...(value.logoKey ? { threadsLogoKey: value.logoKey } : {}),
        },
        ...(!value.logoKey ? { $unset: { threadsLogoKey: 1 } } : {}),
      },
    );

    return { success: true };
  }

  async listLinkableFeatures(organizationId: string, q: unknown) {
    const rows = await Conversation.find({
      organizationId,
      channel: "threads",
      "metadata.thread.category": "feature",
      "metadata.thread.public": true,
      "metadata.deleted": { $ne: true },
      ...buildSubjectSearchFilter(q),
    })
      .sort({ updatedAt: -1 })
      .limit(THREADS_PAGE_SIZE)
      .select("_id subject")
      .lean();

    return rows.map((thread) => ({
      id: String(thread._id),
      title: thread.subject,
    }));
  }

  private async resolveReleaseLinks(organizationId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return [];
    const threads = await Conversation.find({
      _id: { $in: unique },
      organizationId,
      channel: "threads",
      "metadata.thread.category": "feature",
      "metadata.thread.public": true,
      "metadata.deleted": { $ne: true },
    })
      .select("_id subject channel organizationId metadata")
      .lean();
    if (threads.length !== unique.length) {
      throw new AppError("Link only public feature requests", 400);
    }
    return threads;
  }

  async createRelease(organizationId: string, body: unknown) {
    const { value, error } = threadsSchema.release.validate(body);
    if (error) throw new AppError("Check the release entry", 400);

    const links = await this.resolveReleaseLinks(
      organizationId,
      value.linkedThreadIds,
    );
    const release = await ThreadRelease.create({
      organizationId,
      title: value.title,
      description: value.description,
      kind: value.kind,
      linkedThreadIds: links.map((thread) => thread._id),
      ...(value.published ? { publishedAt: new Date() } : {}),
    });

    if (value.published) {
      for (const thread of links) {
        await recordThreadActivity(thread as any, "release", {
          releaseId: String(release._id),
          releaseTitle: value.title,
        });
        void notifyThreadOwner(thread as any, "release");
      }
    }

    return { id: String(release._id) };
  }

  async updateRelease(
    organizationId: string,
    releaseId: unknown,
    body: unknown,
  ) {
    const { value, error } = threadsSchema.release.validate(body);
    if (error) throw new AppError("Check the release entry", 400);

    const links = await this.resolveReleaseLinks(
      organizationId,
      value.linkedThreadIds,
    );
    const existing = await ThreadRelease.findOne({
      _id: parseThreadObjectId(releaseId),
      organizationId,
    });
    if (!existing) throw new AppError("Release not found", 404);

    const firstPublication = value.published && !existing.publishedAt;
    const previouslyLinked = new Set(existing.linkedThreadIds.map(String));
    existing.set({
      title: value.title,
      description: value.description,
      kind: value.kind,
      linkedThreadIds: links.map((thread) => thread._id),
      publishedAt: value.published
        ? existing.publishedAt || new Date()
        : undefined,
    });
    await existing.save();

    if (value.published) {
      for (const thread of links.filter(
        (item) => firstPublication || !previouslyLinked.has(String(item._id)),
      )) {
        await recordThreadActivity(thread as any, "release", {
          releaseId: String(existing._id),
          releaseTitle: value.title,
        });
        void notifyThreadOwner(thread as any, "release");
      }
    }

    return { id: String(existing._id) };
  }

  async deleteRelease(organizationId: string, releaseId: unknown) {
    const removed = await ThreadRelease.deleteOne({
      _id: parseThreadObjectId(releaseId),
      organizationId,
    });
    if (!removed.deletedCount) throw new AppError("Release not found", 404);
  }

  async reorderFeaturedThread(
    organizationId: string,
    threadId: unknown,
    direction: unknown,
  ) {
    if (direction !== "up" && direction !== "down") {
      throw new AppError("Invalid order direction", 400);
    }

    const scope = {
      organizationId,
      channel: "threads",
      "metadata.thread.public": true,
      "metadata.thread.featured": true,
      "metadata.thread.category": {
        $in: [...COMMUNITY_CATEGORIES],
      },
      "metadata.deleted": { $ne: true },
    };

    const rows = await Conversation.find(scope)
      .sort({ "metadata.thread.featuredOrder": 1, updatedAt: -1, _id: -1 })
      .select("_id")
      .lean();
    const targetId = parseThreadObjectId(threadId);
    const index = rows.findIndex((row) => String(row._id) === targetId);
    if (index < 0) throw threadNotFoundError();

    const other = index + (direction === "up" ? -1 : 1);
    if (other < 0 || other >= rows.length) return { success: true };

    const ordered = [...rows];
    [ordered[index], ordered[other]] = [ordered[other], ordered[index]];

    await Conversation.bulkWrite(
      ordered.map((row, position) => ({
        updateOne: {
          filter: { _id: row._id, ...scope },
          update: { $set: { "metadata.thread.featuredOrder": position } },
        },
      })),
      { timestamps: false },
    );

    return { success: true };
  }

  async createAnnouncement(
    organizationId: string,
    userId: string,
    body: unknown,
  ) {
    const { value, error } = threadsSchema.announcement.validate(body);
    if (error) {
      throw new AppError("Enter an announcement title and message", 400);
    }

    const order = await Conversation.countDocuments({
      organizationId,
      channel: "threads",
      "metadata.thread.featured": true,
    });
    const row = await Conversation.create({
      organizationId,
      channel: "threads",
      sessionId: `threads-announcement-${randomUUID()}`,
      subject: value.title,
      createdBy: userId,
      metadata: {
        source: "threads",
        thread: {
          owner: `staff:${userId}`,
          category: "discussion",
          public: true,
          featured: true,
          featuredOrder: order,
          featuredKind: "announcement",
        },
      },
    });
    await Message.create({
      organizationId,
      conversationId: row._id,
      senderId: userId,
      type: "text",
      content: value.text,
      metadata: { source: "web", senderName: "Team" },
    });

    return buildThreadSummary(row);
  }

  async updateThread(
    organizationId: string,
    threadId: unknown,
    input: UpdateManageThreadInput,
  ) {
    const visibility = input.public;
    const status = input.status;
    const progress = input.progress;
    const featured = input.featured;
    const featuredKind = input.featuredKind;

    const validStatus =
      typeof status === "string" &&
      (THREAD_STATUSES as readonly string[]).includes(status);
    const validProgress =
      typeof progress === "string" &&
      (THREAD_PROGRESS_VALUES as readonly string[]).includes(progress);

    if (
      (visibility !== undefined && typeof visibility !== "boolean") ||
      (featured !== undefined && typeof featured !== "boolean") ||
      (featuredKind !== undefined &&
        (typeof featuredKind !== "string" ||
          !(THREAD_FEATURED_KINDS as readonly string[]).includes(
            featuredKind,
          ))) ||
      (featured === false && featuredKind !== undefined) ||
      (featured === true && visibility === false) ||
      (status !== undefined && !validStatus) ||
      (progress !== undefined && !validProgress) ||
      (typeof visibility !== "boolean" &&
        typeof featured !== "boolean" &&
        featuredKind === undefined &&
        !validStatus &&
        !validProgress)
    ) {
      throw new AppError("Choose a valid thread update", 400);
    }

    const nextOrder =
      featured === true
        ? await Conversation.countDocuments({
          organizationId,
          channel: "threads",
          "metadata.thread.featured": true,
        })
        : undefined;

    const row = await Conversation.findOneAndUpdate(
      {
        _id: parseThreadObjectId(threadId),
        organizationId,
        channel: "threads",
        ...(typeof visibility === "boolean" ||
          featured === true ||
          featuredKind !== undefined
          ? {
            "metadata.thread.category": {
              $in: [...COMMUNITY_CATEGORIES],
            },
          }
          : {}),
        ...(featured === true || featuredKind !== undefined
          ? {
            "metadata.thread.public": true,
            "metadata.deleted": { $ne: true },
          }
          : {}),
        ...(featuredKind !== undefined
          ? { "metadata.thread.featured": true }
          : {}),
        ...(featuredKind === "announcement"
          ? { "metadata.thread.owner": /^staff:/ }
          : {}),
        ...(validProgress ? { "metadata.thread.category": "feature" } : {}),
      },
      {
        $set: {
          ...(typeof visibility === "boolean"
            ? { "metadata.thread.public": visibility }
            : {}),
          ...(typeof featured === "boolean" || visibility === false
            ? {
              "metadata.thread.featured":
                visibility === false ? false : featured,
            }
            : {}),
          ...(featured === true
            ? { "metadata.thread.featuredOrder": nextOrder }
            : {}),
          ...(featuredKind !== undefined
            ? { "metadata.thread.featuredKind": featuredKind }
            : {}),
          ...(validStatus ? { status } : {}),
          ...(validProgress ? { "metadata.thread.progress": progress } : {}),
        },
      },
      { new: true, timestamps: validStatus || validProgress },
    );
    if (!row) throw threadNotFoundError();

    if (validProgress) {
      await recordThreadActivity(row, "roadmap", { progress });
      void notifyThreadOwner(row, "roadmap");
    } else if (validStatus) {
      await recordThreadActivity(row, "status", { status });
      void notifyThreadOwner(row, "status");
    }

    return buildThreadSummary(row);
  }
}

export const threadsManageService = new ThreadsManageService();
