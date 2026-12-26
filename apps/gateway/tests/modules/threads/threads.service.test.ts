import { afterEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

const mockConfig = vi.hoisted(() => ({
  app: {
    env: "test",
    apiUrl: "https://api.example.com",
    mode: "self-host",
    threads: { tlsMode: "disabled" as "disabled" | "on-demand" | "external" },
  },
  silo: {
    endpoint: "localhost",
    port: 9000,
    useSSL: false,
    bucketName: "test-bucket",
    accessKey: "test",
    secretKey: "test",
    publicUrl: "http://localhost:9000",
  },
  email: {
    provider: "disabled",
    from: { name: "Test", email: "noreply@example.com" },
  },
  jwt: { secret: "test-jwt-secret" },
  redis: { host: "localhost", port: 6379 },
}));

vi.mock("@shared/infra/config", () => ({
  config: mockConfig,
  default: mockConfig,
}));

vi.mock("@shared/infra/queue", () => ({
  aiQueue: { add: vi.fn() },
  queueConnection: {},
}));

vi.mock("@shared/infra/redis", () => ({
  redisClient: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));

vi.mock("@shared/core/logger", () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock("@sockets/services/socket.service", () => ({
  socketService: {
    emitToConversation: vi.fn(),
    emitToOrg: vi.fn(),
    emitThreadUpdated: vi.fn(),
  },
}));

import {
  Conversation,
  Message,
  Organization,
  ThreadParticipation,
  ThreadRelease,
} from "@shared/models";
import StorageService from "@modules/storage/storage.service";
import KnowledgeService from "@modules/knowledge/knowledge.service";
import { socketService } from "@sockets/services/socket.service";
import {
  buildSubjectSearchFilter,
  parseThreadObjectId,
  parseThreadPage,
  threadsSchema,
} from "@modules/threads/threads.schema";
import {
  buildThreadSummaries,
  formatMessageReactions,
  getReleaseDtos,
  threadsService,
} from "@modules/threads/services/threads.service";
import { threadsManageService } from "@modules/threads/services/threads-manage.service";
import {
  createUnsubscribeToken,
  unsubscribeFromThreadEmail,
} from "@modules/threads/services/threads-notifications.service";

afterEach(() => {
  vi.restoreAllMocks();
  mockConfig.app.env = "test";
});

describe("threads schema helpers & presenters", () => {
  it("validates object IDs, pages, and escaped search filters", () => {
    const validId = new Types.ObjectId().toString();
    expect(parseThreadObjectId(validId)).toBe(validId);
    expect(() => parseThreadObjectId("not-an-id")).toThrow("Thread not found");

    expect(parseThreadPage(undefined)).toBe(0);
    expect(parseThreadPage("3")).toBe(3);
    expect(() => parseThreadPage("-1")).toThrow("Invalid page");

    expect(buildSubjectSearchFilter("")).toEqual({});
    expect(buildSubjectSearchFilter("a+b(c)")).toEqual({
      subject: { $regex: "a\\+b\\(c\\)", $options: "i" },
    });
    expect(() => buildSubjectSearchFilter("x".repeat(101))).toThrow(
      "Search is too long",
    );
  });

  it("formats reactions with deduplicated counts and viewer reacted flag", () => {
    const formatted = formatMessageReactions(
      {
        metadata: {
          reactions: {
            "👍": ["owner-1", "owner-2", "owner-1"],
            "🔥": ["owner-2"],
            "invalid": ["owner-1"],
          },
        },
      },
      "owner-1",
    );

    expect(formatted).toEqual([
      { emoji: "👍", count: 2, reacted: true },
      { emoji: "🔥", count: 1, reacted: false },
    ]);
  });

  it("short-circuits DB aggregations when summarizing empty thread lists or unlinked releases", async () => {
    const msgAgg = vi.spyOn(Message, "aggregate");
    expect(await buildThreadSummaries(new Types.ObjectId().toString(), [])).toEqual([]);
    expect(msgAgg).not.toHaveBeenCalled();

    const releaseFind = {
      sort: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        {
          _id: new Types.ObjectId(),
          title: "v1.0",
          description: "Initial release",
          kind: "release",
          linkedThreadIds: [],
          publishedAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ]),
    };
    vi.spyOn(ThreadRelease, "find").mockReturnValue(releaseFind as never);
    const convFind = vi.spyOn(Conversation, "find");

    const dtos = await getReleaseDtos(new Types.ObjectId().toString(), true);
    expect(dtos).toHaveLength(1);
    expect(dtos[0].linkedThreads).toEqual([]);
    expect(convFind).not.toHaveBeenCalled();
  });
});

describe("ThreadsService & ThreadsManageService", () => {
  it("combines viewer votes and seenAt into a single Participation query in listPortalThreads", async () => {
    const orgId = new Types.ObjectId().toString();
    const rowId = new Types.ObjectId();
    const now = new Date("2026-01-01T10:00:00.000Z");

    vi.spyOn(Conversation, "aggregate").mockResolvedValue([
      {
        items: [
          {
            _id: rowId,
            subject: "Feature request",
            status: "open",
            createdAt: now,
            updatedAt: now,
            metadata: {
              thread: { category: "feature", public: true, owner: "other" },
            },
          },
        ],
        total: [{ count: 1 }],
      },
    ] as never);

    vi.spyOn(ThreadParticipation, "aggregate").mockResolvedValue([
      { _id: rowId, count: 3 },
    ] as never);
    const participationFind = vi
      .spyOn(ThreadParticipation, "find")
      .mockReturnValue({
        select: vi.fn().mockReturnThis(),
        lean: vi.fn().mockResolvedValue([
          { conversationId: rowId, voted: true, seenAt: now },
        ]),
      } as never);
    vi.spyOn(Message, "aggregate")
      .mockResolvedValueOnce([{ _id: rowId, count: 2, participants: [] }] as never)
      .mockResolvedValueOnce([{ _id: rowId, count: 1 }] as never);

    const res = await threadsService.listPortalThreads(
      orgId,
      {},
      {
        owner: "viewer-1",
        email: "viewer@example.com",
        name: "Viewer",
        contactId: "c1",
        sessionId: "s1",
        key: "k1",
      },
    );

    expect(participationFind).toHaveBeenCalledTimes(1);
    expect(res.items[0]).toMatchObject({
      id: rowId.toString(),
      votes: 3,
      voted: true,
      unreadCount: 1,
    });
  });

  it("enforces HTTPS logo URLs in production and verifies logo key ownership in updateSettings", async () => {
    const orgId = new Types.ObjectId().toString();
    mockConfig.app.env = "production";

    await expect(
      threadsManageService.updateSettings(orgId, {
        enabled: true,
        aiEnabled: true,
        title: "Portal",
        logoUrl: "http://insecure.example.com/logo.png",
        accent: "#32685b",
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: "Portal logos must use HTTPS" });

    vi.spyOn(StorageService, "verifyKeyOwnership").mockResolvedValue(false);
    await expect(
      threadsManageService.updateSettings(orgId, {
        enabled: true,
        aiEnabled: true,
        title: "Portal",
        logoUrl: "https://secure.example.com/logo.png",
        logoKey: "foreign/logo.svg",
        accent: "#32685b",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    vi.spyOn(StorageService, "verifyKeyOwnership").mockResolvedValue(true);
    const updateOne = vi
      .spyOn(Organization, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const result = await threadsManageService.updateSettings(orgId, {
      enabled: true,
      aiEnabled: false,
      title: "Support",
      logoUrl: "",
      logoKey: "org/logo.svg",
      accent: "#32685b",
    });

    expect(result).toEqual({ success: true });
    expect(updateOne).toHaveBeenCalledTimes(1);
  });

  it("allows attachment-only replies and rejects empty replies in replyBody schema", () => {
    const attachmentOnly = threadsSchema.replyBody.validate({
      text: "",
      attachments: ["conversations/org1/photo.png"],
    });
    expect(attachmentOnly.error).toBeUndefined();
    expect(attachmentOnly.value.attachments).toEqual([
      "conversations/org1/photo.png",
    ]);

    const emptyReply = threadsSchema.replyBody.validate({
      text: "   ",
      attachments: [],
    });
    expect(emptyReply.error).toBeDefined();
  });

  it("verifies signed unsubscribe tokens and rejects tampered or malformed ones", async () => {
    const orgId = new Types.ObjectId().toString();
    const threadId = new Types.ObjectId().toString();
    const token = createUnsubscribeToken(orgId, threadId, "User@Example.com");

    const participationUpdate = vi
      .spyOn(ThreadParticipation, "updateMany")
      .mockResolvedValue({ modifiedCount: 1 } as never);
    const convUpdate = vi
      .spyOn(Conversation, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 } as never);

    expect(await unsubscribeFromThreadEmail(token)).toBe(true);
    expect(participationUpdate).toHaveBeenCalledWith(
      {
        organizationId: orgId,
        conversationId: threadId,
        notificationEmail: "user@example.com",
      },
      { $set: { following: false } },
    );
    expect(convUpdate).toHaveBeenCalledTimes(1);

    // Tampered signature must fail without touching DB
    participationUpdate.mockClear();
    expect(await unsubscribeFromThreadEmail(`${token}tampered`)).toBe(false);
    expect(await unsubscribeFromThreadEmail("invalid-token")).toBe(false);
    expect(participationUpdate).not.toHaveBeenCalled();
  });

  it("resolves reported replies via dismiss or remove", async () => {
    const orgId = new Types.ObjectId().toString();
    const msgId = new Types.ObjectId().toString();
    const convId = new Types.ObjectId();

    const findUpdate = vi.spyOn(Message, "findOneAndUpdate").mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: msgId, conversationId: convId }),
    } as never);
    const convUpdate = vi
      .spyOn(Conversation, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const removed = await threadsManageService.resolveReportedReply(
      orgId,
      msgId,
      "remove",
    );
    expect(removed).toEqual({ success: true, action: "remove" });
    expect(findUpdate).toHaveBeenCalledWith(
      { _id: msgId, organizationId: orgId },
      expect.objectContaining({
        $set: expect.objectContaining({ "metadata.deleted": true }),
        $unset: { "metadata.reportedBy": "" },
      }),
      { returnDocument: "after" },
    );
    expect(convUpdate).toHaveBeenCalledTimes(1);
    expect(socketService.emitThreadUpdated).toHaveBeenCalledWith(
      String(convId),
    );
  });

  it("merges a duplicate thread, transfers votes/followers, and rejects self-merge", async () => {
    const orgId = new Types.ObjectId().toString();
    const sourceId = new Types.ObjectId();
    const targetId = new Types.ObjectId();

    await expect(
      threadsManageService.mergeThread(
        orgId,
        sourceId.toString(),
        sourceId.toString(),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    const sourceDoc: any = {
      _id: sourceId,
      id: sourceId.toString(),
      organizationId: orgId,
      channel: "threads",
      subject: "Duplicate dark mode",
      status: "open",
      metadata: {
        thread: { category: "feature", public: true, owner: "c1" },
      },
      updatedAt: new Date(),
      markModified: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
    };
    const targetDoc: any = {
      _id: targetId,
      id: targetId.toString(),
      organizationId: orgId,
      channel: "threads",
      subject: "Dark mode support",
      status: "open",
      metadata: {
        thread: { category: "feature", public: true, owner: "c2" },
      },
      updatedAt: new Date(),
    };

    vi.spyOn(Conversation, "findOne")
      .mockResolvedValueOnce(sourceDoc)
      .mockResolvedValueOnce(targetDoc);
    vi.spyOn(ThreadParticipation, "find").mockReturnValue({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        { owner: "voter-1", voted: true, following: true, notificationEmail: "v@example.com" },
      ]),
    } as never);
    const bulkWrite = vi
      .spyOn(ThreadParticipation, "bulkWrite")
      .mockResolvedValue({} as never);
    vi.spyOn(Message, "create").mockResolvedValue({} as never);

    const res = await threadsManageService.mergeThread(
      orgId,
      sourceId.toString(),
      targetId.toString(),
    );

    expect(bulkWrite).toHaveBeenCalledTimes(1);
    expect(sourceDoc.status).toBe("closed");
    expect(sourceDoc.metadata.thread.mergedIntoId).toEqual(targetId);
    expect(res.source.mergedIntoId).toBe(targetId.toString());
    expect(res.source.mergedIntoTitle).toBe("Dark mode support");
  });

  it("promotes a thread and its accepted solution into the Knowledge Base", async () => {
    const orgId = new Types.ObjectId().toString();
    const userId = new Types.ObjectId().toString();
    const threadId = new Types.ObjectId();
    const openingId = new Types.ObjectId();
    const acceptedId = new Types.ObjectId();
    const kbDocId = new Types.ObjectId();

    vi.spyOn(Conversation, "findOne").mockResolvedValue({
      _id: threadId,
      organizationId: orgId,
      channel: "threads",
      subject: "How to reset API key?",
      metadata: {
        thread: {
          category: "question",
          acceptedReplyId: acceptedId.toString(),
        },
      },
    } as never);
    vi.spyOn(Message, "find").mockReturnValue({
      sort: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        { _id: openingId, content: "Where do I rotate my key?", metadata: { source: "threads" } },
        { _id: acceptedId, content: "Go to Settings > API Keys > Rotate.", metadata: { source: "web" } },
      ]),
    } as never);
    const createKb = vi
      .spyOn(KnowledgeService, "createTextEntry")
      .mockResolvedValue({
        _id: kbDocId,
        title: "How to reset API key?",
        status: "queued",
      } as never);
    const convUpdate = vi
      .spyOn(Conversation, "updateOne")
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const result = await threadsManageService.promoteThreadToKnowledge(
      orgId,
      userId,
      threadId.toString(),
    );

    expect(createKb).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "How to reset API key?",
        source: "faq",
        content: expect.stringContaining("Go to Settings > API Keys > Rotate."),
      }),
      userId,
      orgId,
    );
    expect(convUpdate).toHaveBeenCalledWith(
      { _id: threadId, organizationId: orgId },
      { $set: { "metadata.thread.promotedKnowledgeId": kbDocId.toString() } },
      { timestamps: false },
    );
    expect(result).toEqual({
      knowledgeId: kbDocId.toString(),
      title: "How to reset API key?",
      status: "queued",
    });
  });
});
