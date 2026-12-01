import { describe, expect, it } from "vitest";
import { ensureWidgetFollowUp } from "../src/modules/chat/pipelines/widget-follow-up";

describe("widget follow-up buttons", () => {
  it("adds a usable reply option when the model omits one", () => {
    expect(ensureWidgetFollowUp("Here is the answer.", "widget"))
      .toContain('<interaone-button action="I need more help">I need more help</interaone-button>');
  });

  it("keeps model-generated choices and leaves other channels unchanged", () => {
    const answer = 'Choose one.\n<interaone-button action="Show pricing">Pricing</interaone-button>';
    expect(ensureWidgetFollowUp(answer, "widget")).toBe(answer);
    expect(ensureWidgetFollowUp("Here is the answer.", "email")).toBe("Here is the answer.");
  });
});
