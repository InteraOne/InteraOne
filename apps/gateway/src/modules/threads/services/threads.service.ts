import { Types } from "mongoose";
import {
  Conversation,
  Message,
  Organization,
  ThreadParticipation as Participation,
  ThreadRelease,
} from "@shared/models";
import config from "@shared/infra/config";
import logger from "@shared/core/logger";
import { escapeRegex } from "@shared/utils/regex";
import { AppError } from "@shared/core/errors";
import { isQuotaExhausted } from "@shared/security/middleware/rate-limit";
import { aiQueue } from "@shared/infra/queue";
import { redisClient } from "@shared/infra/redis";
import { socketService } from "@sockets/services/socket.service";
import StorageService from "@modules/storage/storage.service";
import { categories, threadScope } from "../threads.access";
import { handoffThread } from "./threads-handoff.service";
import {
  notifyThreadOwner,
  recordThreadActivity,
} from "./threads-notifications.service";
import {
  COMMUNITY_CATEGORIES,
  DEFAULT_THREADS_ACCENT,
  PUBLIC_MESSAGE_FILTER,
  REACTION_EMOJIS,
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
import type {
  PortalActor,
  PortalOrganization,
  ThreadRow,
} from "../threads.types";

const THREAD_SORT_VALUES = [
  "latest",
  "unanswered",
  "trending",
  "solved",
] as const;
const THREAD_ENGAGEMENT_VALUES = ["upvoted", "following"] as const;
const ATTACHMENT_UPLOAD_TTL_SECONDS = 3600;
const ATTACHMENT_DOWNLOAD_TTL_SECONDS = 300;
const DEFAULT_PORTAL_TITLE = "Support & community";
const THREAD_MESSAGES_PAGE_SIZE = 50;
const DELETED_REPLY_PLACEHOLDER = "This reply was deleted.";

// ─── Shared Presenters & Formatters ──────────────────────────────────────────

export function formatPublicLogo(org: {
  threadsLogoKey?: string;
  threadsLogoUrl?: string;
}): string {
  return org.threadsLogoKey
    ? `${config.app.apiUrl}/api/v1/storage/file?key=${encodeURIComponent(org.threadsLogoKey)}`
    : org.threadsLogoUrl || "";
}

export function buildThreadSummary(row: ThreadRow) {
  return {
    id: String(row._id),
    title: row.subject,
    category: row.metadata.thread.category,
    public: row.metadata.thread.public === true,
    status: row.status,
    humanSupport:
      row.metadata.thread.category === "support" &&
      Boolean(row.metadata.escalatedAt || row.metadata.humanJoinedAt),
    acceptedReplyId: row.metadata.thread.acceptedReplyId,
    mergedIntoId: row.metadata.thread.mergedIntoId
      ? String(row.metadata.thread.mergedIntoId)
      : undefined,
    mergedIntoTitle: row.metadata.thread.mergedIntoTitle || undefined,
    promotedKnowledgeId: row.metadata.thread.promotedKnowledgeId || undefined,
    featured: row.metadata.thread.featured === true,
    featuredOrder: row.metadata.thread.featuredOrder,
    featuredKind: row.metadata.thread.featuredKind || "featured",
    official: String(row.metadata.thread.owner || "").startsWith("staff:"),
    progress: row.metadata.thread.progress || "under_review",
    updatedAt: row.updatedAt,
  };
}

export async function buildThreadSummaries(
  organizationId: string,
  rows: ThreadRow[],
) {
  if (rows.length === 0) return [];

  const orgObjectId = new Types.ObjectId(organizationId);
  const rowIds = rows.map((row) => new Types.ObjectId(String(row._id)));
  const featureIds = rows
    .filter((row) => row.metadata.thread.category === "feature")
    .map((row) => new Types.ObjectId(String(row._id)));

  const [totals, activity] = await Promise.all([
    featureIds.length > 0
      ? Participation.aggregate<{ _id: Types.ObjectId; count: number }>([
        {
          $match: {
            organizationId: orgObjectId,
            conversationId: { $in: featureIds },
            voted: true,
          },
        },
        { $group: { _id: "$conversationId", count: { $sum: 1 } } },
      ])
      : Promise.resolve([]),
    Message.aggregate([
      {
        $match: {
          organizationId: orgObjectId,
          conversationId: { $in: rowIds },
          ...PUBLIC_MESSAGE_FILTER,
          "metadata.deleted": { $ne: true },
        },
      },
      {
        $group: {
          _id: "$conversationId",
          count: { $sum: 1 },
          participants: {
            $addToSet: {
              id: "$senderId",
              name: "$metadata.senderName",
              source: "$metadata.source",
            },
          },
        },
      },
    ]),
  ]);

  const votes = new Map(totals.map((row) => [String(row._id), row.count]));
  const counts = new Map(activity.map((row) => [String(row._id), row]));

  return rows.map((row) => {
    const activitySummary = counts.get(String(row._id));
    const profiles = new Map<
      string,
      { id: string; name: string; initials: string; source: string }
    >();

    for (const participant of activitySummary?.participants || []) {
      const participantId = String(participant.id || "unknown");
      if (profiles.has(participantId)) continue;
      const source = String(participant.source || "threads");
      const name =
        source === "ai"
          ? "AI assistant"
          : source === "web"
            ? participant.name || "Support team"
            : participant.name || "Community member";
      const initials = String(name)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("");
      profiles.set(participantId, {
        id: participantId,
        name: String(name),
        initials: initials || "?",
        source,
      });
    }

    return {
      replyCount: Math.max(0, (activitySummary?.count || 0) - 1),
      participantCount: profiles.size,
      participantProfiles: Array.from(profiles.values()).slice(0, 4),
      ...buildThreadSummary(row),
      votes: votes.get(String(row._id)) ?? 0,
    };
  });
}

export function formatMessageReactions(
  message: { metadata: Record<string, any> },
  owner?: string,
) {
  const stored = message.metadata.reactions;
  if (!stored || typeof stored !== "object") return [];
  return REACTION_EMOJIS.flatMap((emoji) => {
    const owners = Array.isArray(stored[emoji])
      ? stored[emoji].filter(
        (value: unknown): value is string => typeof value === "string",
      )
      : [];
    return owners.length
      ? [
        {
          emoji,
          count: new Set(owners).size,
          reacted: Boolean(owner && owners.includes(owner)),
        },
      ]
      : [];
  });
}

export async function getReleaseDtos(
  organizationId: string,
  publishedOnly: boolean,
) {
  const releases = await ThreadRelease.find({
    organizationId,
    ...(publishedOnly ? { publishedAt: { $lte: new Date() } } : {}),
  })
    .sort({ publishedAt: -1, createdAt: -1 })
    .lean();

  const ids = releases.flatMap((release) => release.linkedThreadIds || []);
  const links =
    ids.length > 0
      ? await Conversation.find({
        _id: { $in: ids },
        organizationId,
        channel: "threads",
        "metadata.thread.category": "feature",
        "metadata.thread.public": true,
        "metadata.deleted": { $ne: true },
      })
        .select("_id subject")
        .lean()
      : [];

  const byId = new Map(links.map((thread) => [String(thread._id), thread]));

  return releases.map((release) => ({
    id: String(release._id),
    title: release.title,
    description: release.description,
    kind: release.kind,
    publishedAt: release.publishedAt,
    createdAt: release.createdAt,
    updatedAt: release.updatedAt,
    linkedThreads: (release.linkedThreadIds || []).flatMap((threadId) => {
      const thread = byId.get(String(threadId));
      return thread ? [{ id: String(thread._id), title: thread.subject }] : [];
    }),
  }));
}

// ─── Portal Service ──────────────────────────────────────────────────────────

class ThreadsService {
  async resolvePortalBySlug(slug: string): Promise<PortalOrganization | null> {
    return (await Organization.findOne({
      slug,
      isActive: true,
    })
      .select(
        "name slug logoUrl subscriptionStatus threadsEnabled threadsTitle threadsAccent threadsAiEnabled threadsLogoUrl threadsLogoKey",
      )
      .lean()) as PortalOrganization | null;
  }

  getPortalInfo(org: PortalOrganization) {
    return {
      name: org.name,
      slug: org.slug,
      logoUrl: formatPublicLogo(org) || org.logoUrl,
      title: org.threadsTitle || DEFAULT_PORTAL_TITLE,
      accent: org.threadsAccent || DEFAULT_THREADS_ACCENT,
    };
  }

  async findReadableThread(
    organizationId: string,
    threadId: unknown,
    owner?: string,
  ) {
    const row = await Conversation.findOne({
      ...threadScope(organizationId, owner),
      _id: parseThreadObjectId(threadId),
    });
    if (!row) throw threadNotFoundError();
    return row;
  }

  async listPortalThreads(
    organizationId: string,
    query: Record<string, unknown>,
    actor?: PortalActor,
  ) {
    const engagement = query.engagement;
    const featured = query.featured;
    if (featured && featured !== "1")
      throw new AppError("Invalid featured filter", 400);

    const publicOnly = query.publicOnly;
    if (publicOnly && publicOnly !== "1")
      throw new AppError("Invalid public filter", 400);

    if (
      engagement &&
      !(THREAD_ENGAGEMENT_VALUES as readonly string[]).includes(
        String(engagement),
      )
    )
      throw new AppError("Invalid engagement filter", 400);

    if (engagement && !actor) {
      throw new AppError("Sign in to continue", 401);
    }

    const scope = threadScope(
      organizationId,
      actor?.owner,
      query.mine === "1",
    );

    const category = query.category;
    if (category && !categories.some((k) => k === category))
      throw new AppError("Invalid category", 400);

    const progress = query.progress;
    if (
      progress &&
      !(THREAD_PROGRESS_VALUES as readonly string[]).includes(String(progress))
    )
      throw new AppError("Invalid progress", 400);

    const sort = query.sort || "latest";
    const statusFilter = query.status;
    if (
      statusFilter &&
      (typeof statusFilter !== "string" ||
        !(THREAD_STATUSES as readonly string[]).includes(statusFilter))
    )
      throw new AppError("Invalid status filter", 400);

    if (!(THREAD_SORT_VALUES as readonly string[]).includes(String(sort)))
      throw new AppError("Invalid sorting", 400);

    const engagedThreads = engagement
      ? await Participation.find({
        organizationId,
        owner: actor!.owner,
        [engagement === "upvoted" ? "voted" : "following"]: true,
      }).distinct("conversationId")
      : undefined;

    const scopeFilter = {
      ...scope,
      ...buildSubjectSearchFilter(query.q),
      ...(publicOnly === "1" ? { "metadata.thread.public": true } : {}),
      ...(featured === "1"
        ? {
          "metadata.thread.public": true,
          "metadata.thread.featured": true,
          "metadata.thread.category": {
            $in: [...COMMUNITY_CATEGORIES],
          },
        }
        : {}),
      ...(engagedThreads ? { _id: { $in: engagedThreads } } : {}),
      ...(sort === "solved" ? { status: "resolved" } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(category
        ? { $and: [{ "metadata.thread.category": category }] }
        : {}),
      ...(progress
        ? {
          "metadata.thread.progress":
            progress === "under_review"
              ? { $in: ["under_review", null] }
              : progress,
        }
        : {}),
    };

    const requestedPage = parseThreadPage(query.page);
    const orgObjectId = new Types.ObjectId(organizationId);

    const [resultPage] = await Conversation.aggregate([
      {
        $match: {
          ...scopeFilter,
          organizationId: orgObjectId,
        },
      },
      {
        $lookup: {
          from: Message.collection.name,
          let: { conversation: "$_id", org: "$organizationId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversation"] },
                    { $eq: ["$organizationId", "$$org"] },
                  ],
                },
                ...PUBLIC_MESSAGE_FILTER,
                "metadata.deleted": { $ne: true },
              },
            },
            { $count: "count" },
          ],
          as: "activity",
        },
      },
      {
        $lookup: {
          from: Participation.collection.name,
          let: { conversation: "$_id", org: "$organizationId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversation"] },
                    { $eq: ["$organizationId", "$$org"] },
                  ],
                },
                voted: true,
              },
            },
            { $count: "count" },
          ],
          as: "voteActivity",
        },
      },
      {
        $addFields: {
          messageCount: {
            $ifNull: [{ $arrayElemAt: ["$activity.count", 0] }, 0],
          },
          voteCount: {
            $ifNull: [{ $arrayElemAt: ["$voteActivity.count", 0] }, 0],
          },
        },
      },
      ...(sort === "unanswered"
        ? [{ $match: { messageCount: { $lte: 1 }, status: "open" } }]
        : []),
      {
        $sort:
          featured === "1"
            ? { "metadata.thread.featuredOrder": 1, updatedAt: -1, _id: -1 }
            : sort === "trending"
              ? { voteCount: -1, messageCount: -1, updatedAt: -1, _id: -1 }
              : { updatedAt: -1, _id: -1 },
      },
      {
        $facet: {
          items: [
            { $skip: requestedPage * THREADS_PAGE_SIZE },
            { $limit: THREADS_PAGE_SIZE },
          ],
          total: [{ $count: "count" }],
        },
      },
    ]);

    const rows: ThreadRow[] = resultPage?.items ?? [];
    const total: number = resultPage?.total?.[0]?.count ?? 0;

    const [result, viewerParticipations] = await Promise.all([
      buildThreadSummaries(organizationId, rows),
      actor && rows.length > 0
        ? Participation.find({
          organizationId,
          owner: actor.owner,
          conversationId: { $in: rows.map((row) => row._id) },
        })
          .select("conversationId voted seenAt")
          .lean()
        : Promise.resolve([]),
    ]);

    const votedIds = new Set(
      viewerParticipations
        .filter((item) => item.voted)
        .map((item) => String(item.conversationId)),
    );
    const seenById = new Map(
      viewerParticipations.map((item) => [
        String(item.conversationId),
        item.seenAt,
      ]),
    );

    const unread =
      actor && rows.length
        ? await Message.aggregate<{ _id: Types.ObjectId; count: number }>([
          {
            $match: {
              organizationId: orgObjectId,
              $or: rows.map((row) => ({
                conversationId: row._id,
                createdAt: {
                  $gt:
                    seenById.get(String(row._id)) ||
                    row.createdAt ||
                    new Date(0),
                },
              })),
              ...PUBLIC_MESSAGE_FILTER,
              "metadata.deleted": { $ne: true },
              senderId: { $ne: actor.owner },
            },
          },
          { $group: { _id: "$conversationId", count: { $sum: 1 } } },
        ])
        : [];
    const unreadById = new Map(
      unread.map((item) => [String(item._id), item.count]),
    );

    return {
      items: result.map((thread) => ({
        ...thread,
        voted: votedIds.has(thread.id),
        unreadCount: unreadById.get(thread.id) || 0,
      })),
      page: requestedPage,
      pageSize: THREADS_PAGE_SIZE,
      total,
      hasNextPage: (requestedPage + 1) * THREADS_PAGE_SIZE < total,
    };
  }

  async findSimilarThreads(
    organizationId: string,
    titleParam: unknown,
    owner?: string,
  ) {
    if (typeof titleParam !== "string") {
      throw new AppError("Enter a title to find similar threads", 400);
    }

    const title = titleParam.trim().slice(0, 180);
    const terms = Array.from(
      new Set(
        title
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((term) => term.length >= 3),
      ),
    ).slice(0, 8);
    if (terms.length < 2) return [];

    const rows = await Conversation.find({
      ...threadScope(organizationId, owner),
      $or: terms.map((term) => ({
        subject: { $regex: escapeRegex(term), $options: "i" },
      })),
    })
      .sort({ status: -1, updatedAt: -1 })
      .limit(20);

    const normalized = new Set(terms);
    const ranked = rows
      .map((row) => ({
        row,
        score: String(row.subject || "")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .reduce((score, word) => score + (normalized.has(word) ? 1 : 0), 0),
      }))
      .filter(({ score }) => score >= 2)
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.row.updatedAt.getTime() - a.row.updatedAt.getTime(),
      )
      .slice(0, 4)
      .map(({ row }) => row);

    return buildThreadSummaries(organizationId, ranked);
  }

  async getUpdatesFeed(organizationId: string, actor: PortalActor) {
    const [participation, owned] = await Promise.all([
      Participation.find({
        organizationId,
        owner: actor.owner,
        $or: [
          { following: true },
          { seenAt: { $exists: true }, muted: { $ne: true } },
        ],
      })
        .sort({ seenAt: -1 })
        .lean(),
      Conversation.find({
        organizationId,
        channel: "threads",
        "metadata.thread.owner": actor.owner,
        "metadata.deleted": { $ne: true },
      })
        .select("_id")
        .lean(),
    ]);

    const ids = [
      ...new Set([
        ...participation.map((item) => String(item.conversationId)),
        ...owned.map((item) => String(item._id)),
      ]),
    ];
    if (!ids.length) return [];

    const rows = await Conversation.find({
      ...threadScope(organizationId, actor.owner),
      _id: { $in: ids },
    }).lean();
    if (!rows.length) return [];

    const seen = new Map(
      participation.map((item) => [String(item.conversationId), item.seenAt]),
    );
    const byId = new Map(rows.map((row) => [String(row._id), row]));

    const candidates = await Message.find({
      organizationId,
      $and: [
        {
          $or: rows.map((row) => ({
            conversationId: row._id,
            createdAt: { $gt: row.createdAt },
          })),
        },
        {
          $or: [
            {
              ...PUBLIC_MESSAGE_FILTER,
              "metadata.deleted": { $ne: true },
            },
            { type: "system", "metadata.source": "threads_activity" },
          ],
        },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const events = candidates.filter(
      (message) =>
        message.senderId !== actor.owner &&
        message.metadata.actorOwner !== actor.owner,
    );

    const eventThreadIds = new Set(
      events.map((message) => String(message.conversationId)),
    );
    const summariesById = new Map(
      (
        await buildThreadSummaries(
          organizationId,
          rows.filter((row) => eventThreadIds.has(String(row._id))),
        )
      ).map((thread) => [thread.id, thread]),
    );

    return events.flatMap((message) => {
      const threadId = String(message.conversationId);
      if (!byId.has(threadId)) return [];
      const thread = summariesById.get(threadId);
      if (!thread) return [];
      return [
        {
          id: String(message._id),
          type:
            message.metadata.source === "threads_activity"
              ? message.metadata.activityType
              : "reply",
          at: message.createdAt,
          messageId:
            message.type === "text"
              ? String(message._id)
              : message.metadata.replyId,
          progress: message.metadata.progress,
          status: message.metadata.status,
          releaseId: message.metadata.releaseId,
          releaseTitle: message.metadata.releaseTitle,
          read: Boolean(
            seen.get(threadId) && message.createdAt <= seen.get(threadId)!,
          ),
          author:
            message.metadata.source === "ai"
              ? "AI assistant"
              : message.metadata.source === "threads_activity"
                ? undefined
                : message.metadata.source === "web"
                  ? "Support team"
                  : message.metadata.senderName || "Community member",
          thread,
        },
      ];
    });
  }

  async markThreadRead(
    organizationId: string,
    threadId: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    await Participation.updateOne(
      {
        organizationId,
        conversationId: row._id,
        owner: actor.owner,
      },
      { $max: { seenAt: new Date() } },
      { upsert: true },
    );
  }

  async getThreadDetail(
    organizationId: string,
    threadId: unknown,
    query: { before?: unknown; focus?: unknown },
    actor?: PortalActor,
  ) {
    const viewedAt = new Date();
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor?.owner,
    );
    const filter = { organizationId, conversationId: row._id };

    const [messages, opening] = await Promise.all([
      Message.find({
        ...filter,
        ...PUBLIC_MESSAGE_FILTER,
        ...(query.before
          ? { _id: { $lt: parseThreadObjectId(query.before) } }
          : query.focus
            ? { _id: { $lte: parseThreadObjectId(query.focus) } }
            : {}),
      })
        .sort({ _id: -1 })
        .limit(THREAD_MESSAGES_PAGE_SIZE + 1),
      Message.findOne({ ...filter, ...PUBLIC_MESSAGE_FILTER }).sort({
        _id: 1,
      }),
    ]);

    const more = messages.length > THREAD_MESSAGES_PAGE_SIZE;
    const shown = messages.slice(0, THREAD_MESSAGES_PAGE_SIZE).reverse();
    const replyToIds = shown
      .map((message) => message.metadata.replyToId)
      .filter((replyToId): replyToId is string => typeof replyToId === "string");

    const participationKey = { ...filter, owner: actor?.owner };
    const [referenced, participation, threadSummaries] = await Promise.all([
      replyToIds.length
        ? Message.find({
          ...filter,
          ...PUBLIC_MESSAGE_FILTER,
          _id: { $in: replyToIds },
        })
        : Promise.resolve([]),
      actor ? Participation.findOne(participationKey) : Promise.resolve(null),
      buildThreadSummaries(organizationId, [row]),
    ]);

    if (actor && !query.before) {
      await Participation.updateOne(
        participationKey,
        { $max: { seenAt: viewedAt } },
        { upsert: true },
      );
    }

    const referencedById = new Map(
      referenced.map((message) => [message.id, message]),
    );
    const formatAuthor = (message: (typeof shown)[number]) =>
      message.metadata.source === "threads"
        ? message.senderId === actor?.owner
          ? "You"
          : message.metadata.senderName || "Community member"
        : message.metadata.source === "ai"
          ? "AI assistant"
          : "Support team";

    const [thread] = threadSummaries;
    return {
      ...thread,
      more,
      voted: !!participation?.voted,
      following: !!participation?.following,
      canManage: row.metadata.thread.owner === actor?.owner,
      opening: opening
        ? {
          id: opening.id,
          text: opening.content,
          attachments: opening.metadata.attachments || [],
          reactions: formatMessageReactions(opening, actor?.owner),
          at: opening.createdAt,
          author:
            opening.metadata.source === "threads" &&
              opening.senderId === actor?.owner
              ? "You"
              : opening.metadata.senderName || "Community member",
        }
        : null,
      messages: shown.map((m) => {
        const replyTo = referencedById.get(m.metadata.replyToId);
        return {
          id: m.id,
          text: m.metadata.deleted ? DELETED_REPLY_PLACEHOLDER : m.content,
          own: m.metadata.source === "threads" && m.senderId === actor?.owner,
          deleted: !!m.metadata.deleted,
          edited: !!m.metadata.edited,
          reactions: formatMessageReactions(m, actor?.owner),
          ...(replyTo && {
            replyTo: {
              id: replyTo.id,
              text: replyTo.metadata.deleted
                ? DELETED_REPLY_PLACEHOLDER
                : replyTo.content,
              author: formatAuthor(replyTo),
              deleted: !!replyTo.metadata.deleted,
            },
          }),
          attachments: m.metadata.deleted ? [] : m.metadata.attachments || [],
          at: m.createdAt,
          author: formatAuthor(m),
        };
      }),
    };
  }

  async createAttachmentUpload(
    organizationId: string,
    actor: PortalActor,
    body: unknown,
  ) {
    const { error, value } = threadsSchema.attachment.validate(body);
    if (error) {
      throw new AppError(
        "Choose a PNG, JPEG, WebP, PDF, text or ZIP file up to 10 MB",
        400,
      );
    }

    const upload = await StorageService.generateConversationUploadUrl(
      value.fileName,
      value.mimeType,
      organizationId,
    );
    await redisClient.set(
      `threads:upload:${organizationId}:${actor.owner}:${upload.fileKey}`,
      JSON.stringify({
        name: value.fileName,
        key: upload.fileKey,
        mimeType: value.mimeType,
      }),
      { EX: ATTACHMENT_UPLOAD_TTL_SECONDS },
    );

    return {
      uploadUrl: upload.uploadUrl,
      key: upload.fileKey,
      name: value.fileName,
    };
  }

  async getAttachmentDownloadUrl(
    organizationId: string,
    threadId: unknown,
    key: unknown,
    owner?: string,
  ) {
    const row = await this.findReadableThread(organizationId, threadId, owner);
    if (typeof key !== "string") throw threadNotFoundError();

    const exists = await Message.exists({
      organizationId,
      conversationId: row._id,
      ...PUBLIC_MESSAGE_FILTER,
      "metadata.deleted": { $ne: true },
      "metadata.attachments.key": key,
    });
    if (!exists) throw threadNotFoundError();

    return {
      url: await StorageService.generatePresignedDownloadUrl(
        key,
        ATTACHMENT_DOWNLOAD_TTL_SECONDS,
      ),
    };
  }

  async acceptSolution(
    organizationId: string,
    threadId: unknown,
    replyId: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    if (row.metadata.thread.owner !== actor.owner) {
      throw new AppError("Only the thread author can accept a solution", 403);
    }
    if (row.status !== "open") {
      throw new AppError("This thread is closed to answers", 409);
    }

    const [opening, message] = await Promise.all([
      Message.findOne({
        organizationId,
        conversationId: row._id,
        ...PUBLIC_MESSAGE_FILTER,
      })
        .sort({ _id: 1 })
        .select("_id"),
      Message.findOne({
        _id: parseThreadObjectId(replyId),
        organizationId,
        conversationId: row._id,
        senderId: { $ne: actor.owner },
        ...PUBLIC_MESSAGE_FILTER,
        "metadata.deleted": { $ne: true },
      }),
    ]);

    if (!message || message.id === String(opening?._id)) {
      throw threadNotFoundError();
    }

    await Conversation.updateOne(
      { _id: row._id, organizationId },
      {
        $set: {
          "metadata.thread.acceptedReplyId": message.id,
          status: "resolved",
        },
      },
    );
    await recordThreadActivity(row, "solution", {
      replyId: message.id,
      actorOwner: actor.owner,
    });
    void notifyThreadOwner(row, "solution", actor.email);
  }

  async updateFollowPreference(
    organizationId: string,
    threadId: unknown,
    following: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    if (typeof following !== "boolean") {
      throw new AppError("Invalid follow preference", 400);
    }

    await Participation.updateOne(
      {
        organizationId,
        conversationId: row._id,
        owner: actor.owner,
      },
      {
        $set: {
          following,
          muted: !following,
          notificationEmail: actor.email,
        },
        $max: { seenAt: new Date() },
      },
      { upsert: true },
    );
  }

  async editReply(
    organizationId: string,
    threadId: unknown,
    replyId: unknown,
    body: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    const { error, value } = threadsSchema.replyEdit.validate(body);
    if (error) {
      throw new AppError("Enter a reply up to 12000 characters", 400);
    }

    const message = await Message.findOneAndUpdate(
      {
        _id: parseThreadObjectId(replyId),
        organizationId,
        conversationId: row._id,
        senderId: actor.owner,
        "metadata.source": "threads",
        "metadata.deleted": { $ne: true },
      },
      { $set: { content: value.text, "metadata.edited": true } },
    );
    if (!message) throw threadNotFoundError();
  }

  async deleteReply(
    organizationId: string,
    threadId: unknown,
    replyId: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    const opening = await Message.findOne({
      organizationId,
      conversationId: row._id,
      ...PUBLIC_MESSAGE_FILTER,
    }).sort({ _id: 1 });

    if (String(opening?._id) === replyId) {
      throw new AppError("The original post cannot be deleted here", 400);
    }

    const validReplyId = parseThreadObjectId(replyId);
    const message = await Message.findOneAndUpdate(
      {
        _id: validReplyId,
        organizationId,
        conversationId: row._id,
        senderId: actor.owner,
        "metadata.source": "threads",
      },
      { $set: { content: DELETED_REPLY_PLACEHOLDER, "metadata.deleted": true } },
    );
    if (!message) throw threadNotFoundError();

    await Conversation.updateOne(
      {
        _id: row._id,
        organizationId,
        "metadata.thread.acceptedReplyId": validReplyId,
      },
      { $unset: { "metadata.thread.acceptedReplyId": "" } },
    );
  }

  async reportReply(
    organizationId: string,
    threadId: unknown,
    replyId: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    const message = await Message.findOneAndUpdate(
      {
        _id: parseThreadObjectId(replyId),
        organizationId,
        conversationId: row._id,
      },
      { $addToSet: { "metadata.reportedBy": actor.owner } },
    );
    if (!message) throw threadNotFoundError();
  }

  async setMessageReaction(
    organizationId: string,
    threadId: unknown,
    messageId: unknown,
    body: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    const { error, value } = threadsSchema.reaction.validate(body);
    if (error) throw new AppError("Choose a supported reaction", 400);

    const path = `metadata.reactions.${value.emoji}`;
    const message = await Message.updateOne(
      {
        _id: parseThreadObjectId(messageId),
        organizationId,
        conversationId: row._id,
        ...PUBLIC_MESSAGE_FILTER,
        "metadata.deleted": { $ne: true },
      },
      value.reacted
        ? { $addToSet: { [path]: actor.owner } }
        : { $pull: { [path]: actor.owner } },
    );
    if (!message.matchedCount) throw threadNotFoundError();
  }

  async setFeatureVote(
    organizationId: string,
    threadId: unknown,
    voted: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    if (
      row.metadata.thread.category !== "feature" ||
      !row.metadata.thread.public ||
      typeof voted !== "boolean"
    ) {
      throw new AppError("Voting is unavailable", 400);
    }

    await Participation.updateOne(
      {
        organizationId,
        conversationId: row._id,
        owner: actor.owner,
      },
      { $set: { voted } },
      { upsert: true },
    );
  }

  async publishPost(
    org: PortalOrganization,
    organizationId: string,
    actor: PortalActor,
    body: unknown,
    create: boolean,
    threadId?: unknown,
  ) {
    const { error, value } = (
      create ? threadsSchema.createThread : threadsSchema.replyBody
    ).validate(body);
    if (error || !value) {
      throw new AppError("Check the thread fields and try again", 400);
    }
    if (create && value.replyToId) {
      throw new AppError("A new thread cannot reply to another message", 400);
    }

    const row = create
      ? new Conversation({
        organizationId,
        channel: "threads",
        sessionId: actor.sessionId,
        subject: value.title,
        metadata: {
          source: "threads",
          contactId: actor.contactId,
          linkedContactId: actor.contactId,
          customer: {
            name: actor.name,
            email: actor.email,
            startedAt: new Date(),
          },
          thread: {
            owner: actor.owner,
            notificationEmail: actor.email,
            category: value.category,
            public: value.category !== "support",
          },
        },
      })
      : await this.findReadableThread(organizationId, threadId, actor.owner);

    if (row.status !== "open") {
      throw new AppError("This thread is closed to replies", 409);
    }

    const replyTo =
      !create && value.replyToId
        ? await Message.findOne({
          _id: parseThreadObjectId(value.replyToId),
          organizationId,
          conversationId: row._id,
          ...PUBLIC_MESSAGE_FILTER,
        })
        : null;
    if (!create && value.replyToId && !replyTo) {
      throw new AppError("The message you are replying to is unavailable", 400);
    }

    // Claim an accepting conversation before publishing a reply.
    if (!create) {
      const touched = await Conversation.updateOne(
        {
          ...threadScope(organizationId, actor.owner),
          _id: row._id,
          status: "open",
        },
        { $currentDate: { updatedAt: true } },
      );
      if (!touched.matchedCount) {
        throw new AppError("Thread no longer accepts replies", 409);
      }
    }

    const attachments = await Promise.all(
      (value.attachments || []).map(async (key: string) => {
        const grant = await redisClient.get(
          `threads:upload:${organizationId}:${actor.owner}:${key}`,
        );
        if (!grant) {
          throw new AppError("Attachment expired. Upload it again", 400);
        }
        return JSON.parse(grant);
      }),
    );

    const message = await Message.create({
      organizationId,
      conversationId: row._id,
      senderId: actor.owner,
      type: "text",
      content: value.text,
      metadata: {
        source: "threads",
        senderName: actor.name,
        attachments,
        ...(replyTo && { replyToId: replyTo.id }),
      },
    });

    if (create) {
      // The opening message is inaccessible until the conversation exists.
      try {
        await row.save();
      } catch (saveError) {
        if (
          !(await Conversation.exists({ _id: row._id, organizationId }))
        ) {
          await Message.deleteOne({ _id: message._id, organizationId });
        }
        throw saveError;
      }
    } else {
      await Conversation.updateOne(
        { _id: row._id, organizationId },
        { $max: { updatedAt: message.createdAt } },
        { timestamps: false },
      );
    }

    await Participation.updateOne(
      { organizationId, conversationId: row._id, owner: actor.owner },
      {
        $max: {
          seenAt:
            row.updatedAt > message.createdAt
              ? row.updatedAt
              : message.createdAt,
        },
      },
      { upsert: true },
    ).catch((participationError) =>
      logger.warn("Could not record Threads participation", {
        error: participationError,
        conversationId: row.id,
      }),
    );

    if (!create) void notifyThreadOwner(row, "reply");

    socketService.emitToConversation(row.id, "new_message", {
      conversationId: row.id,
      message: {
        _id: message.id,
        content: message.content,
        type: "text",
        senderId: actor.owner,
        metadata: message.metadata,
        createdAt: message.createdAt,
      },
    });
    socketService.emitThreadUpdated(row.id);

    let handedOff = false;
    if (
      row.metadata.thread.category === "support" &&
      !row.assignedTo &&
      !row.metadata.escalatedAt &&
      !row.metadata.humanJoinedAt
    ) {
      let queued = false;
      try {
        if (
          org.threadsAiEnabled &&
          (!org.subscriptionStatus || org.subscriptionStatus === "active") &&
          !(await isQuotaExhausted(organizationId))
        ) {
          await aiQueue.add(
            "process",
            {
              organizationId,
              conversationId: row.id,
              messageId: message.id,
              content:
                value.text ||
                `[Attachment: ${attachments.map((a: { name?: string }) => a.name || "file").join(", ")}]`,
              companyName: org.name,
              aiEnabled: true,
              channel: "threads",
              fallbackToAgent: true,
            },
            { jobId: message.id },
          );
          queued = true;
        }
      } catch (queueError) {
        logger.error("Could not enqueue Threads AI reply", {
          error: queueError,
          conversationId: row.id,
        });
      } finally {
        if (!queued) {
          handedOff = true;
          await handoffThread(
            organizationId,
            row.id,
            org.threadsAiEnabled
              ? "AI support unavailable"
              : "Support team requested",
            { notify: !create },
          );
        }
      }
    }

    socketService.emitToOrg(organizationId, "thread_activity", {
      conversationId: row.id,
    });
    if (create && !handedOff) {
      socketService.emitToOrg(organizationId, "conversation_pending", {
        conversationId: row.id,
      });
    }

    return { id: row.id };
  }

  async escalateSupportThread(
    organizationId: string,
    threadId: unknown,
    actor: PortalActor,
  ) {
    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    if (
      row.metadata.thread.owner !== actor.owner ||
      row.metadata.thread.category !== "support"
    ) {
      throw threadNotFoundError();
    }
    if (row.status !== "open") {
      throw new AppError("This thread is closed to replies", 409);
    }
    await handoffThread(
      organizationId,
      row.id,
      "Customer requested the support team",
    );
  }

  async updateSupportThreadStatus(
    organizationId: string,
    threadId: unknown,
    desired: unknown,
    actor: PortalActor,
  ) {
    if (desired !== "open" && desired !== "resolved") {
      throw new AppError("Invalid thread status", 400);
    }

    const row = await this.findReadableThread(
      organizationId,
      threadId,
      actor.owner,
    );
    if (
      row.metadata.thread.owner !== actor.owner ||
      row.metadata.thread.category !== "support"
    ) {
      throw threadNotFoundError();
    }
    if (row.status === "closed") {
      throw new AppError("This thread was closed by the team", 409);
    }

    if (row.status !== desired) {
      const changed = await Conversation.updateOne(
        { _id: row._id, organizationId, status: row.status },
        { $set: { status: desired } },
      );
      if (!changed.modifiedCount) {
        throw new AppError("The thread status has changed", 409);
      }
      await recordThreadActivity(row, "status", {
        status: desired,
        actorOwner: actor.owner,
      });
      void notifyThreadOwner(row, "status", actor.email);
      const event = { conversationId: row.id, status: desired };
      socketService.emitToConversation(row.id, "status_updated", event);
      socketService.emitToOrg(organizationId, "status_updated", event);
    }
  }
}

export const threadsService = new ThreadsService();
