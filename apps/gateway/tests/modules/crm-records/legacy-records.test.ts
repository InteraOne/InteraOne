import { afterEach, describe, expect, it, vi } from "vitest";
import { CrmRecord } from "../../../src/shared/models";
import { CrmRecordsService } from "../../../src/modules/crm-records/crm-records.service";

afterEach(() => vi.restoreAllMocks());

describe("Deals after removing Leads", () => {
  it("lists legacy lead records as deals without exposing the old type", async () => {
    const legacy = {
      _id: { toString: () => "legacy-id" },
      title: "Existing prospect",
      recordType: "lead",
      value: 100,
      currency: "USD",
      stage: "qualified",
      activities: [],
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const query = {
      populate: vi.fn(),
      sort: vi.fn(),
      lean: vi.fn().mockResolvedValue([legacy]),
    };
    query.populate.mockReturnValue(query);
    query.sort.mockReturnValue(query);
    const find = vi.spyOn(CrmRecord, "find").mockReturnValue(query as never);

    const records = await new CrmRecordsService().list("org-id");

    expect(find).toHaveBeenCalledWith({ organizationId: "org-id", archivedAt: null });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: "legacy-id", title: "Existing prospect" });
    expect(records[0]).not.toHaveProperty("recordType");
  });
});
