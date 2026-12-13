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
import {
  buildSubjectSearchFilter,
  parseThreadObjectId,
  parseThreadPage,
} from "@modules/threads/threads.schema";
import {
  buildThreadSummaries,
  formatMessageReactions,
  getReleaseDtos,
  threadsService,
} from "@modules/threads/services/threads.service";
import { threadsManageService } from "@modules/threads/services/threads-manage.service";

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
});
