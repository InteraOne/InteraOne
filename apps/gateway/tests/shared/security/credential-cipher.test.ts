import { describe, expect, it, vi } from "vitest";

vi.mock("@shared/infra/config", () => ({
  default: {
    customActions: { encryptionKey: "test-only-credential-key" },
  },
}));

import {
  decryptCustomActionCredential,
  encryptCustomActionCredential,
} from "@shared/security/credential-cipher";

describe("credential cipher", () => {
  it("round-trips custom action credentials without storing plaintext", () => {
    const token = "EAAB-secret-page-token";
    const encrypted = encryptCustomActionCredential(token);

    expect(encrypted).not.toContain(token);
    expect(decryptCustomActionCredential(encrypted)).toBe(token);
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptCustomActionCredential("secret");
    const replacement = encrypted.endsWith("A") ? "B" : "A";
    const tampered = `${encrypted.slice(0, -1)}${replacement}`;

    expect(() => decryptCustomActionCredential(tampered)).toThrow();
  });
});
