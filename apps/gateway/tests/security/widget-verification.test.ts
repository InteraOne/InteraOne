import { describe, expect, it } from "vitest";
import { storedWidgetMessage } from "../../src/sockets/handlers/widget-verification";

describe("widget verification message storage", () => {
  it("redacts standalone and older labeled codes with appended page context", () => {
    expect(storedWidgetMessage("617981")).toBe("[verification code redacted]");
    expect(storedWidgetMessage("code: 617981\\n\\n[PAGE_CONTEXT]\\nPage Title: Help"))
      .toBe("[verification code redacted]");
  });

  it("preserves ordinary messages containing numbers", () => {
    expect(storedWidgetMessage("Order 617981 needs help")).toBe("Order 617981 needs help");
  });
});
