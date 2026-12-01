import { Types } from "mongoose";
import {
  Contact,
  ContactFieldDefinition,
  ContactTag,
  Conversation,
  IContactFieldDefinition,
  Organization,
} from "@shared/models";
import { serializeCustomFields } from "@shared/utils/custom-fields";

export const normalizeTag = (tag: string) => tag.trim().toLowerCase();

export const DEFAULT_AI_TAGGING_LIMITS = {
  maxWorkspaceTags: 30,
  maxTagsPerContact: 5,
  maxNewTagsPerConversation: 2,
} as const;

export type AiTaggingLimits = {
  maxWorkspaceTags: number;
  maxTagsPerContact: number;
  maxNewTagsPerConversation: number;
};

// A conservative key catches formatting, common singular/plural forms, and a
// small set of CRM synonyms without merging unrelated user-defined tags.
export function tagSemanticKey(value: string): string {
  const aliases: Record<string, string> = {
    clients: "customer", client: "customer", customers: "customer",
    leads: "prospect", lead: "prospect", prospects: "prospect",
  };
  return normalizeTag(value).normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(/\s+/)
    .map((word) => aliases[word] || (word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word))
    .sort().join(" ");
}

export function validateFieldValues(
  definitions: Pick<
    IContactFieldDefinition,
    "key" | "label" | "type" | "required" | "options"
  >[],
  values: Record<string, unknown>,
  previous: Record<string, unknown> = {},
): Record<string, unknown> {
  const fields = new Map(definitions.map((field) => [field.key, field]));
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (["__proto__", "constructor", "prototype"].includes(key))
      throw new Error(`Invalid contact field key: ${key}`);
    const field = fields.get(key);
    if (!field) {
      if (
        Object.prototype.hasOwnProperty.call(previous, key) &&
        JSON.stringify(previous[key]) === JSON.stringify(value)
      ) {
        result[key] = value;
        continue;
      }
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(key))
        throw new Error(`Invalid contact field key: ${key}`);
      throw new Error(`Unknown contact field: ${key}`);
    }
    if (value === null || value === "") continue;
    if (
      field.type === "text" &&
      (typeof value !== "string" || value.length > 500)
    ) {
      throw new Error(`${field.label} must be text under 500 characters`);
    }
    if (
      field.type === "number" &&
      (typeof value !== "number" || !Number.isFinite(value))
    ) {
      throw new Error(`${field.label} must be a number`);
    }
    if (field.type === "boolean" && typeof value !== "boolean") {
      throw new Error(`${field.label} must be true or false`);
    }
    if (
      field.type === "date" &&
      (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value)
    ) {
      throw new Error(`${field.label} must be a valid date`);
    }
    if (
      field.type === "select" &&
      (typeof value !== "string" || !field.options.includes(value))
    ) {
      throw new Error(`${field.label} must be one of its allowed options`);
    }
    result[key] = value;
  }
  for (const field of definitions) {
    if (
      field.required &&
      (result[field.key] === undefined ||
        result[field.key] === null ||
        result[field.key] === "")
    ) {
      throw new Error(`${field.label} is required`);
    }
  }
  return result;
}

export class ContactsMetadataService {
  async getAiTaggingSettings(organizationId: string) {
    const organization = await Organization.findById(organizationId)
      .select("aiTaggingLimits aiCreatedContactTagCount").lean();
    if (!organization) throw new Error("Workspace not found");
    return {
      limits: { ...DEFAULT_AI_TAGGING_LIMITS, ...organization.aiTaggingLimits },
      aiCreatedTagCount: organization.aiCreatedContactTagCount || 0,
    };
  }

  async updateAiTaggingLimits(organizationId: string, limits: Partial<AiTaggingLimits>) {
    const updates = Object.fromEntries(
      Object.entries(limits).map(([key, value]) => [`aiTaggingLimits.${key}`, value]),
    );
    await Organization.findByIdAndUpdate(organizationId, { $set: updates }, { runValidators: true });
    return this.getAiTaggingSettings(organizationId);
  }

  async applyAiTags(organizationId: string, contactId: string, conversationId: string, suggestions: unknown) {
    if (!Array.isArray(suggestions)) return;
    const settings = await this.getAiTaggingSettings(organizationId);
    const limits = settings.limits;
    const orgId = new Types.ObjectId(organizationId);
    const contactObjectId = new Types.ObjectId(contactId);
    const conversationObjectId = new Types.ObjectId(conversationId);
    const existing = await this.listTags(organizationId);
    const byMeaning = new Map<string, string>();
    for (const name of existing) {
      const key = tagSemanticKey(name);
      if (!byMeaning.has(key)) byMeaning.set(key, name);
    }
    const currentContact = await Contact.findOne({ _id: contactObjectId, organizationId: orgId })
      .select("tags").lean();
    if (!currentContact) return;
    const contactMeanings = new Set((currentContact.tags || []).map(tagSemanticKey));
    const seen = new Set<string>();
    const reused: string[] = [];
    const novel: string[] = [];
    for (const raw of suggestions) {
      if (typeof raw !== "string") continue;
      const name = normalizeTag(raw);
      if (!name || name.length > 40) continue;
      const key = tagSemanticKey(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const match = byMeaning.get(key);
      (match ? reused : novel).push(match || name);
    }

    const assign = async (name: string) => {
      const key = tagSemanticKey(name);
      if (contactMeanings.has(key)) return false;
      const updated = await Contact.findOneAndUpdate(
        {
          _id: contactObjectId, organizationId: orgId, tags: { $ne: name },
          $expr: { $lt: [{ $size: { $ifNull: ["$aiTags", []] } }, limits.maxTagsPerContact] },
        },
        { $addToSet: { tags: name, aiTags: name } },
        { returnDocument: "after" },
      );
      if (updated) contactMeanings.add(key);
      return Boolean(updated);
    };
    for (const name of reused) await assign(name);

    for (const name of novel) {
      const contact = await Contact.findOne({ _id: contactObjectId, organizationId: orgId })
        .select("tags aiTags").lean();
      if (!contact || (contact.aiTags?.length || 0) >= limits.maxTagsPerContact) break;
      if ((contact.tags || []).some((tag) => tagSemanticKey(tag) === tagSemanticKey(name))) continue;
      // Recheck after earlier candidates or another request created the tag.
      const matching = await ContactTag.find({ organizationId: orgId }).select("name").lean();
      const match = matching.find((tag) => tagSemanticKey(tag.name) === tagSemanticKey(name));
      if (match) { await assign(match.name); continue; }
      const reservedConversation = await Conversation.findOneAndUpdate(
        {
          _id: conversationObjectId, organizationId: orgId,
          $expr: { $lt: [{ $ifNull: ["$aiCreatedContactTagCount", 0] }, limits.maxNewTagsPerConversation] },
        },
        { $inc: { aiCreatedContactTagCount: 1 } },
      );
      if (!reservedConversation) continue;
      const reservedWorkspace = await Organization.findOneAndUpdate(
        {
          _id: orgId,
          $expr: { $lt: [{ $ifNull: ["$aiCreatedContactTagCount", 0] }, limits.maxWorkspaceTags] },
        },
        { $inc: { aiCreatedContactTagCount: 1 } },
      );
      if (!reservedWorkspace) {
        await Conversation.updateOne({ _id: conversationObjectId, organizationId: orgId }, { $inc: { aiCreatedContactTagCount: -1 } });
        continue;
      }
      let created = false;
      try {
        await ContactTag.create({ organizationId: orgId, name, createdBy: "ai", semanticKey: tagSemanticKey(name) });
        created = true;
        await assign(name);
      } catch (error) {
        // A concurrent request may have inserted the same tag. Reuse it.
        const duplicate = await ContactTag.findOne({ organizationId: orgId, $or: [{ name }, { semanticKey: tagSemanticKey(name), createdBy: "ai" }] });
        if (duplicate) await assign(duplicate.name);
        else throw error;
      } finally {
        if (!created) {
          await Organization.updateOne({ _id: orgId }, { $inc: { aiCreatedContactTagCount: -1 } });
          await Conversation.updateOne({ _id: conversationObjectId, organizationId: orgId }, { $inc: { aiCreatedContactTagCount: -1 } });
        }
      }
    }
  }
  async listTags(organizationId: string) {
    const [catalog, contactTags, conversationTags] = await Promise.all([
      ContactTag.find({ organizationId }).sort({ name: 1 }).lean(),
      Contact.distinct("tags", { organizationId }),
      Conversation.distinct("tags", { organizationId }),
    ]);
    return [
      ...new Set(
        [...catalog.map((tag) => tag.name), ...contactTags, ...conversationTags]
          .map((tag) => normalizeTag(String(tag)))
          .filter(Boolean),
      ),
    ].sort();
  }

  async ensureTags(organizationId: string, tags: string[]) {
    const normalized = [...new Set(tags.map(normalizeTag).filter(Boolean))];
    if (normalized.length === 0) return;
    if (normalized.some((tag) => tag.length > 40))
      throw new Error("Tag names must be under 40 characters");
    await ContactTag.bulkWrite(
      normalized.map((name) => ({
        updateOne: {
          filter: { organizationId: new Types.ObjectId(organizationId), name },
          update: {
            $setOnInsert: {
              organizationId: new Types.ObjectId(organizationId),
              name,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }

  async renameTag(organizationId: string, oldName: string, nextName: string) {
    const oldTag = normalizeTag(oldName);
    const newTag = normalizeTag(nextName);
    if (!oldTag || !newTag || newTag.length > 40)
      throw new Error("Invalid tag name");
    if (oldTag === newTag) return;
    const scoped = { organizationId: new Types.ObjectId(organizationId) };
    await this.ensureTags(organizationId, [newTag]);
    for (const model of [Contact, Conversation]) {
      const filter = { ...scoped, tags: oldTag };
      await model.updateMany(filter, { $addToSet: { tags: newTag } });
      await model.updateMany(filter, { $pull: { tags: oldTag } });
    }
    const oldCatalog = await ContactTag.findOneAndDelete({ ...scoped, name: oldTag });
    await Contact.updateMany({ ...scoped, aiTags: oldTag }, { $addToSet: { aiTags: newTag } });
    await Contact.updateMany({ ...scoped, aiTags: oldTag }, { $pull: { aiTags: oldTag } });
    if (oldCatalog?.createdBy === "ai") await Organization.updateOne({ _id: scoped.organizationId }, { $inc: { aiCreatedContactTagCount: -1 } });
  }

  async deleteTag(organizationId: string, name: string) {
    const tag = normalizeTag(name);
    if (!tag) throw new Error("Invalid tag name");
    const scoped = { organizationId: new Types.ObjectId(organizationId) };
    const catalog = await ContactTag.findOneAndDelete({ ...scoped, name: tag });
    await Promise.all([
      Contact.updateMany({ ...scoped, tags: tag }, { $pull: { tags: tag } }),
      Contact.updateMany({ ...scoped, aiTags: tag }, { $pull: { aiTags: tag } }),
      Conversation.updateMany(
        { ...scoped, tags: tag },
        { $pull: { tags: tag } },
      ),
    ]);
    if (catalog?.createdBy === "ai") await Organization.updateOne({ _id: scoped.organizationId }, { $inc: { aiCreatedContactTagCount: -1 } });
  }

  async listFields(organizationId: string) {
    return ContactFieldDefinition.find({ organizationId })
      .sort({ createdAt: 1 })
      .lean();
  }

  async createField(
    organizationId: string,
    data: {
      key: string;
      label: string;
      type: "text" | "number" | "date" | "boolean" | "select";
      required?: boolean;
      options?: string[];
    },
  ) {
    if (
      ["name", "email", "phone", "company", "tags", "status", "owner"].includes(
        data.key,
      )
    ) {
      throw new Error("This key is reserved for a standard contact field");
    }
    const count = await ContactFieldDefinition.countDocuments({
      organizationId,
    });
    if (count >= 30)
      throw new Error("A workspace can have at most 30 contact fields");
    if (data.type === "select" && !data.options?.length)
      throw new Error("Select fields need at least one option");
    if (data.type !== "select" && data.options?.length)
      throw new Error("Only select fields can have options");
    return ContactFieldDefinition.create({
      ...data,
      organizationId: new Types.ObjectId(organizationId),
    });
  }

  async updateField(
    organizationId: string,
    key: string,
    data: {
      label?: string;
      required?: boolean;
      options?: string[];
    },
  ) {
    if (data.options) {
      const existing = await ContactFieldDefinition.findOne({
        organizationId: new Types.ObjectId(organizationId),
        key,
      });
      if (!existing) throw new Error("Contact field not found");
      if (existing.type !== "select" || data.options.length === 0)
        throw new Error("Select fields need at least one option");
      const invalidValue = await Contact.exists({
        organizationId: new Types.ObjectId(organizationId),
        [`customFields.${key}`]: {
          $exists: true,
          $nin: [...data.options, null, ""],
        },
      });
      if (invalidValue)
        throw new Error(
          "An existing contact uses an option that would be removed",
        );
    }
    const field = await ContactFieldDefinition.findOneAndUpdate(
      { organizationId: new Types.ObjectId(organizationId), key },
      { $set: data },
      { returnDocument: "after", runValidators: true },
    );
    if (!field) throw new Error("Contact field not found");
    return field;
  }

  async deleteField(organizationId: string, key: string) {
    const scoped = { organizationId: new Types.ObjectId(organizationId), key };
    const field = await ContactFieldDefinition.findOneAndDelete(scoped);
    if (!field) throw new Error("Contact field not found");
    await Contact.updateMany(
      { organizationId: scoped.organizationId },
      { $unset: { [`customFields.${key}`]: 1 } },
    );
  }

  async validateContactFields(
    organizationId: string,
    values: Record<string, unknown>,
    previous: Record<string, unknown> = {},
  ) {
    const definitions = await this.listFields(organizationId);
    return validateFieldValues(
      definitions,
      values,
      serializeCustomFields(previous),
    );
  }
}
