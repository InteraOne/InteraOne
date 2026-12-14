import { describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

const { find } = vi.hoisted(() => ({ find: vi.fn() }));
vi.mock("@shared/models", () => ({ Knowledge: { find } }));

import { indexedFaqSuggestions } from "../../../src/modules/widget/widget-suggestions";

describe("widget knowledge suggestions", () => {
  it("shows available linked FAQs using their current titles and preserves showOutside", async () => {
    const activeId = new Types.ObjectId();
    const unavailableId = new Types.ObjectId();
    find.mockReturnValue({
      select: () => ({ lean: async () => [{ _id: activeId, title: "How do refunds work?" }] }),
    });

    const suggestions = await indexedFaqSuggestions("org-id", [
      { faqId: String(activeId), text: "Old title", showOutside: true },
      { faqId: String(unavailableId), text: "Deleted or failed FAQ", showOutside: true },
      { text: "Generic prompt", showOutside: true },
    ]);

    expect(suggestions).toEqual([
      { faqId: String(activeId), text: "How do refunds work?", showOutside: true },
    ]);
    expect(find).toHaveBeenCalledWith(expect.objectContaining({
      organizationId: "org-id", source: "faq",
    }));
  });
});
