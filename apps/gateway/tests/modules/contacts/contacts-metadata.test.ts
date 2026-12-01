import { describe, expect, it } from "vitest";
import {
  normalizeTag,
  tagSemanticKey,
  DEFAULT_AI_TAGGING_LIMITS,
  validateFieldValues,
} from "../../../src/modules/contacts/contacts-metadata.service";

const fields = [
  {
    key: "tier",
    label: "Tier",
    type: "select" as const,
    required: true,
    options: ["Gold", "Silver"],
  },
  {
    key: "renewal_date",
    label: "Renewal date",
    type: "date" as const,
    required: false,
    options: [],
  },
  {
    key: "score",
    label: "Score",
    type: "number" as const,
    required: false,
    options: [],
  },
  {
    key: "opted_in",
    label: "Opted in",
    type: "boolean" as const,
    required: false,
    options: [],
  },
];

describe("contact metadata validation", () => {
  it("normalizes tag names for manual and AI assignment", () => {
    expect(normalizeTag("  VIP  ")).toBe("vip");
    expect(tagSemanticKey("High-value Clients")).toBe(tagSemanticKey("high value customers"));
    expect(tagSemanticKey("Prospects")).toBe(tagSemanticKey("lead"));
    expect(tagSemanticKey("enterprise")).not.toBe(tagSemanticKey("prospect"));
    expect(DEFAULT_AI_TAGGING_LIMITS).toEqual({
      maxWorkspaceTags: 30,
      maxTagsPerContact: 5,
      maxNewTagsPerConversation: 2,
    });
  });

  it("accepts defined values of the correct types", () => {
    expect(
      validateFieldValues(fields, {
        tier: "Gold",
        renewal_date: "2026-12-01",
        score: 5,
        opted_in: false,
      }),
    ).toEqual({
      tier: "Gold",
      renewal_date: "2026-12-01",
      score: 5,
      opted_in: false,
    });
  });

  it("rejects missing required fields, invalid dates, and unknown keys", () => {
    expect(() => validateFieldValues(fields, {})).toThrow("Tier is required");
    expect(() =>
      validateFieldValues(fields, { tier: "Gold", renewal_date: "2026-02-31" }),
    ).toThrow("valid date");
    expect(() =>
      validateFieldValues(fields, { tier: "Gold", unknown: "x" }),
    ).toThrow("Unknown contact field");
  });

  it("preserves unchanged legacy values on edit", () => {
    expect(
      validateFieldValues(
        fields,
        { tier: "Silver", legacyValue: { source: "old" } },
        { legacyValue: { source: "old" } },
      ),
    ).toEqual({ tier: "Silver", legacyValue: { source: "old" } });
  });
});
