import { describe, expect, it } from "vitest";
import { contactsSchema } from "../../../src/modules/contacts/contacts.schema";

describe("contactsSchema CRM fields", () => {
  it("accepts a persisted manual contact with CRM metadata", () => {
    const { error, value } = contactsSchema.createContact.validate({
      name: "Priya Sharma",
      email: "priya@example.com",
      lifecycleStage: "prospect",
      acquisitionSource: "whatsapp",
      preferredChannel: "whatsapp",
      nextFollowUpAt: "2026-09-21T10:00:00.000Z",
    });

    expect(error).toBeUndefined();
    expect(value.lifecycleStage).toBe("prospect");
  });

  it("rejects unsupported lifecycle and retired lead status values", () => {
    const lifecycle = contactsSchema.updateContact.validate({
      lifecycleStage: "opportunity",
    });
    const lead = contactsSchema.updateContact.validate({
      leadStatus: "waiting_forever",
    });

    expect(lifecycle.error).toBeDefined();
    expect(lead.error).toBeDefined();
  });

  it("supports clearing owner, preferred channel, and follow-up", () => {
    const { error } = contactsSchema.updateContact.validate({
      ownerId: null,
      preferredChannel: null,
      nextFollowUpAt: null,
    });

    expect(error).toBeUndefined();
  });

  it("accepts CRM list filters", () => {
    const { error } = contactsSchema.listContactsQuery.validate({
      lifecycleStage: "churned",
      tags: "vip,at risk",
      organization: "Acme",
      ownerId: "507f1f77bcf86cd799439011",
      customFieldKey: "customer_tier",
      customFieldValue: "enterprise",
      interactionRange: "30d",
    });

    expect(error).toBeUndefined();
    expect(
      contactsSchema.listContactsQuery.validate({ ownerId: "unassigned" })
        .error,
    ).toBeUndefined();
  });

  it("requires both custom field filter parts", () => {
    expect(
      contactsSchema.listContactsQuery.validate({ customFieldKey: "tier" })
        .error,
    ).toBeDefined();
  });

  it("validates workspace field definitions", () => {
    expect(
      contactsSchema.createField.validate({
        key: "account_tier",
        label: "Account tier",
        type: "select",
        options: ["Gold", "Silver"],
      }).error,
    ).toBeUndefined();
    expect(
      contactsSchema.createField.validate({
        key: "$where",
        label: "Unsafe",
        type: "text",
      }).error,
    ).toBeDefined();
  });

  it("keeps malformed AI tag suggestions from rejecting a contact upsert", () => {
    const { error } = contactsSchema.upsertFromAI.validate({
      organizationId: "507f1f77bcf86cd799439011",
      conversationId: "507f1f77bcf86cd799439012",
      name: "Priya",
      tags: ["valid", 42, { name: "invalid" }],
    });
    expect(error).toBeUndefined();
  });

  it("validates admin AI tagging limits", () => {
    expect(contactsSchema.aiTaggingLimits.validate({ maxWorkspaceTags: 0 }).error).toBeUndefined();
    expect(contactsSchema.aiTaggingLimits.validate({ maxTagsPerContact: -1 }).error).toBeDefined();
    expect(contactsSchema.aiTaggingLimits.validate({ maxNewTagsPerConversation: 1.5 }).error).toBeDefined();
  });
});
