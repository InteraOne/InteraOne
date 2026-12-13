import { createHmac } from "node:crypto";
import { describe, it, expect } from "vitest";
import { verifySlackSignature } from "@modules/channels/strategies/SlackChannelStrategy";
import { stripInteraOneWidgetTags } from "@shared/utils/markdown";
import { escapeRegex } from "@shared/utils/regex";

describe("channel inbound security & shared helpers", () => {
  const signingSecret = "test-signing-secret";
  const rawBody = JSON.stringify({ type: "event_callback", event: { text: "hello" } });

  it("accepts a valid Slack HMAC signature within the replay window", () => {
    const nowSeconds = 1_700_000_000;
    const timestampHeader = String(nowSeconds - 30);
    const signatureHeader =
      "v0=" +
      createHmac("sha256", signingSecret)
        .update(`v0:${timestampHeader}:${rawBody}`, "utf8")
        .digest("hex");

    expect(
      verifySlackSignature({
        signingSecret,
        timestampHeader,
        signatureHeader,
        rawBody,
        nowSeconds,
      }),
    ).toEqual({ valid: true });
  });

  it("rejects stale timestamps and invalid Slack signatures", () => {
    const nowSeconds = 1_700_000_000;
    const staleTimestamp = String(nowSeconds - 600);
    const validSig =
      "v0=" +
      createHmac("sha256", signingSecret)
        .update(`v0:${staleTimestamp}:${rawBody}`, "utf8")
        .digest("hex");

    expect(
      verifySlackSignature({
        signingSecret,
        timestampHeader: staleTimestamp,
        signatureHeader: validSig,
        rawBody,
        nowSeconds,
      }).valid,
    ).toBe(false);

    expect(
      verifySlackSignature({
        signingSecret,
        timestampHeader: String(nowSeconds),
        signatureHeader: "v0=deadbeef",
        rawBody,
        nowSeconds,
      }).valid,
    ).toBe(false);
  });

  it("strips InteraOne widget tags cleanly across external channels", () => {
    const input =
      'Hello <interaone-button action="Yes">Yes</interaone-button><interaone-form><interaone-input name="email" placeholder="Email"/></interaone-form> world';
    expect(stripInteraOneWidgetTags(input)).toBe("Hello  world");
  });

  it("escapes regex metacharacters safely", () => {
    const escaped = escapeRegex("user+test(1).[a-z]*$");
    expect(new RegExp(`^${escaped}$`).test("user+test(1).[a-z]*$")).toBe(true);
    expect(new RegExp(`^${escaped}$`).test("userXtest1a")).toBe(false);
  });
});
