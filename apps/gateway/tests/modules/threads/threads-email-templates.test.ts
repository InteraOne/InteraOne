import { describe, expect, it } from "vitest";
import {
  buildThreadSignInCodeEmail,
  buildThreadUpdateEmail,
  renderThreadUnsubscribePage,
  type ThreadEmailEvent,
} from "../../../src/modules/threads/services/threads-email-templates";

describe("threads email templates", () => {
  it("builds branded HTML and text sign-in code email", () => {
    const email = buildThreadSignInCodeEmail({
      portalName: "Acme Community",
      code: "482910",
      accent: "#3b82f6",
      logoUrl: "https://cdn.acme.test/logo.png",
    });

    expect(email.subject).toBe("Your Acme Community sign-in code");
    expect(email.html).toContain("<strong>482910</strong>");
    expect(email.html).toContain("#3b82f6");
    expect(email.html).toContain("https://cdn.acme.test/logo.png");
    expect(email.html).toContain("Expires in 10 minutes");
    expect(email.text).toContain("482910");
  });

  it("escapes unsafe HTML and falls back on invalid accent or logo URL", () => {
    const email = buildThreadSignInCodeEmail({
      portalName: `<script>alert("x")</script>`,
      code: "123456",
      accent: "javascript:alert(1)",
      logoUrl: "javascript:alert(1)",
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("#f46d50");
    expect(email.html).not.toContain("javascript:");
  });

  it.each<ThreadEmailEvent>([
    "reply",
    "status",
    "handoff",
    "roadmap",
    "solution",
    "release",
  ])("builds branded HTML and text email for %s event", (event) => {
    const email = buildThreadUpdateEmail({
      event,
      portalName: "Acme",
      threadId: "65f0a1b2c3d4e5f6a7b8c9d0",
      threadUrl: "https://support.acme.test/thread/65f0a1b2c3d4e5f6a7b8c9d0",
      threadTitle: "Add dark mode toggle",
      category: "feature",
      status: "open",
      progress: "planned",
      accent: "#f46d50",
    });

    expect(email.subject).toContain("Add dark mode toggle");
    expect(email.html).toContain("Add dark mode toggle");
    expect(email.html).toContain("#THR-9D0");
    expect(email.html).toContain(
      "https://support.acme.test/thread/65f0a1b2c3d4e5f6a7b8c9d0",
    );
    expect(email.text).toContain("Add dark mode toggle");
    expect(email.text).toContain(
      "https://support.acme.test/thread/65f0a1b2c3d4e5f6a7b8c9d0",
    );

    if (event === "reply") {
      expect(email.html).toContain("new reply");
    }
    if (event === "roadmap") {
      expect(email.html).toContain("Planned");
    }
  });

  it("includes unsubscribe link in HTML and plain-text update emails when provided", () => {
    const email = buildThreadUpdateEmail({
      event: "reply",
      portalName: "Acme",
      threadId: "65f0a1b2c3d4e5f6a7b8c9d0",
      threadUrl: "https://support.acme.test/thread/65f0a1b2c3d4e5f6a7b8c9d0",
      threadTitle: "Billing question",
      unsubscribeUrl:
        "https://api.acme.test/api/v1/threads/unsubscribe?token=abc.123",
    });

    expect(email.html).toContain("Unsubscribe from this thread");
    expect(email.html).toContain(
      "https://api.acme.test/api/v1/threads/unsubscribe?token=abc.123",
    );
    expect(email.text).toContain(
      "Mute email updates for this thread: https://api.acme.test/api/v1/threads/unsubscribe?token=abc.123",
    );
  });

  it("renders confirmation and error HTML pages for thread unsubscribe", () => {
    const okHtml = renderThreadUnsubscribePage(true);
    expect(okHtml).toContain("Notifications muted");
    expect(okHtml).toContain("Unsubscribed");

    const errHtml = renderThreadUnsubscribePage(false);
    expect(errHtml).toContain("Invalid unsubscribe link");
    expect(errHtml).toContain("Error");
  });
});
