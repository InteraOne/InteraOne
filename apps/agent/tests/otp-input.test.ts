import { describe, expect, it } from "vitest";
import { exactOtpCode } from "../src/modules/chat/utils/chat.utils";

describe("verification code input", () => {
  it("accepts six-digit widget submissions and older labeled submissions", () => {
    expect(exactOtpCode("123456")).toBe("123456");
    expect(exactOtpCode("code: 123456")).toBe("123456");
    expect(exactOtpCode("Verification code: 123456")).toBe("123456");
    expect(exactOtpCode("code: 123456\\n\\n[PAGE_CONTEXT]\\nPage Title: Help"))
      .toBe("123456");
    expect(exactOtpCode("123456\n\n[PAGE_CONTEXT]\nPage Title: Help"))
      .toBe("123456");
  });

  it("does not treat unrelated numbers or malformed codes as OTPs", () => {
    expect(exactOtpCode("Order 123456")).toBeNull();
    expect(exactOtpCode("code: 12345")).toBeNull();
    expect(exactOtpCode("code: 123456\nPlease call me")).toBeNull();
  });
});
