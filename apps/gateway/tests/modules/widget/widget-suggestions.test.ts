import { describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

const { find } = vi.hoisted(() => ({ find: vi.fn() }));
vi.mock("@shared/models", () => ({ Knowledge: { find } }));

import { indexedFaqSuggestions } from "../../../src/modules/widget/widget-suggestions";

describe("widget knowledge suggestions", () => {
  it("shows only indexed linked FAQs using their current titles", async () => {
    const indexedId = new Types.ObjectId();
    const unavailableId = new Types.ObjectId();
    find.mockReturnValue({
      select: () => ({ lean: async () => [{ _id: indexedId, title: "How do refunds work?" }] }),
    });

    const suggestions = await indexedFaqSuggestions("org-id", [
      { faqId: String(indexedId), text: "Old title", showOutside: true },
      { faqId: String(unavailableId), text: "Pending FAQ", showOutside: true },
      { text: "Generic prompt", showOutside: true },
    ]);

    expect(suggestions.map((item) => item.text)).toEqual(["How do refunds work?"]);
    expect(find).toHaveBeenCalledWith(expect.objectContaining({
      organizationId: "org-id", source: "faq", status: "indexed",
    }));
  });
});
