import { afterEach, describe, expect, it, vi } from "vitest";
import { Contact, Conversation, Ticket } from "../../src/shared/models";
import { canAccessAiTicket, verifiedAiEmail } from "../../src/shared/security/ai-identity";

const org = "507f1f77bcf86cd799439011";
const conversation = "507f1f77bcf86cd799439012";

afterEach(() => vi.restoreAllMocks());

function mockVerification(state: Record<string, unknown>) {
  vi.spyOn(Conversation, "findOne").mockReturnValue({
    select: () => ({ lean: async () => ({ metadata: { identityVerification: state } }) }),
  } as never);
}

describe("AI resource authorization", () => {
  it("requires a recent completed verification challenge", async () => {
    mockVerification({ email: "a@example.com", verifiedAt: new Date(), codeHash: "pending" });
    expect(await verifiedAiEmail(org, conversation)).toBeNull();
    expect(await verifiedAiEmail(org, "invalid")).toBeNull();
  });

  it("rejects another requester's ticket within the same workspace", async () => {
    mockVerification({ email: "a@example.com", verifiedAt: new Date() });
    vi.spyOn(Ticket, "findOne").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: "507f1f77bcf86cd799439014", contactId: null, metadata: { requesterEmail: "b@example.com" } }) }),
    } as never);
    expect(await canAccessAiTicket(org, conversation, "TKT-123")).toBe(false);
  });

  it("allows a ticket linked to the verified requester", async () => {
    mockVerification({ email: "a@example.com", verifiedAt: new Date() });
    vi.spyOn(Ticket, "findOne").mockReturnValue({
      select: () => ({ lean: async () => ({ _id: "507f1f77bcf86cd799439014", contactId: "507f1f77bcf86cd799439013", metadata: {} }) }),
    } as never);
    vi.spyOn(Contact, "exists").mockResolvedValue({ _id: "507f1f77bcf86cd799439013" } as never);
    expect(await canAccessAiTicket(org, conversation, "TKT-123")).toBe(true);
  });
});
