import { Types } from "mongoose";
import { randomUUID } from "crypto";
import {
  Contact,
  Conversation,
  Message,
  ContactConflict,
  Membership,
  CrmRecord,
  Account,
  Channel,
  ContactFieldDefinition,
} from "@shared/models";
import {
  ContactWriteInput,
  ListContactsOptions,
  UpsertFromAIInput,
} from "./contacts.types";
import logger from "@shared/core/logger";
import { serializeCustomFields } from "@shared/utils/custom-fields";
import { escapeRegex } from "@shared/utils/regex";
import { ChannelService } from "@modules/channels/channels.service";
import { ContactsMetadataService, normalizeTag } from "./contacts-metadata.service";

const metadataService = new ContactsMetadataService();
const normalizeLifecycle = (value?: string) => {
  if (value === "qualified" || value === "opportunity") return "prospect";
  if (value === "inactive" || value === "lost") return "churned";
  return value || "new";
};

export class ContactsService {
  async listContacts(
    organizationId: string,
    options: ListContactsOptions = {},
  ) {
    const limit = Math.min(Math.max(options.limit || 100, 1), 300);
    const page = Math.max(options.page || 1, 1);
    const query: Record<string, unknown> = { organizationId };
    if (options.contactId) query._id = new Types.ObjectId(options.contactId);

    if (options.search?.trim()) {
      const term = options.search.trim();
      const regex = new RegExp(escapeRegex(term), "i");
      query.$or = [
        { name: regex },
        { email: regex },
        { phone: regex },
        { company: regex },
      ];
    }

    if (options.lifecycleStage) {
      query.lifecycleStage = options.lifecycleStage === "prospect"
        ? { $in: ["prospect", "qualified", "opportunity"] }
        : options.lifecycleStage === "churned"
          ? { $in: ["churned", "inactive", "lost"] }
          : options.lifecycleStage;
    }
    if (options.acquisitionSource) {
      query.acquisitionSource = options.acquisitionSource;
    }
    if (options.ownerId) query.ownerId = options.ownerId === "unassigned" ? null : new Types.ObjectId(options.ownerId);
    if (options.followUp === "overdue") {
      query.nextFollowUpAt = { $ne: null, $lt: new Date() };
    } else if (options.followUp === "upcoming") {
      query.nextFollowUpAt = { $gte: new Date() };
    }

    const orgObjectId = new Types.ObjectId(organizationId);
    const hasCustomFieldFilter =
      Boolean(options.customFieldKey) && options.customFieldValue !== undefined;
    if (hasCustomFieldFilter) {
      const exists = await ContactFieldDefinition.exists({
        organizationId: orgObjectId,
        key: options.customFieldKey,
      });
      if (!exists) throw new Error("Contact field not found");
    }

    const canPaginateInDb =
      !options.tags?.length &&
      !options.organization?.trim() &&
      !hasCustomFieldFilter &&
      !options.interactionRange &&
      !options.activityRange &&
      !options.conversationRange &&
      options.sort !== "conversations";

    const dbSort: Record<string, 1 | -1> =
      options.sort === "name"
        ? { name: 1 }
        : options.sort === "created"
          ? { createdAt: -1 }
          : { lastActivityAt: -1 };

    let totalFromDb: number | null = null;
    let resolvedPageFromDb = page;
    let contactsQuery = Contact.find(query)
      .populate("ownerId", "name email")
      .populate("accountId", "name website industry")
      .sort(dbSort);

    if (canPaginateInDb) {
      totalFromDb = await Contact.countDocuments(query);
      const totalPagesFromDb = Math.max(Math.ceil(totalFromDb / limit), 1);
      resolvedPageFromDb = Math.min(page, totalPagesFromDb);
      contactsQuery = contactsQuery
        .skip((resolvedPageFromDb - 1) * limit)
        .limit(limit);
    }

    const contacts = await contactsQuery.lean();

    if (contacts.length === 0) {
      return {
        contacts: [],
        total: totalFromDb ?? 0,
        page: 1,
        limit,
        totalPages: 1,
      };
    }

    const contactIds = contacts.map((c) => c._id);
    const sessionIds = contacts.map((c) => c.sessionId).filter(Boolean);
    const emails = contacts.map((c) => c.email).filter(Boolean);
    const phones = contacts.map((c) => c.phone).filter(Boolean);

    const conversationOrClauses: Record<string, unknown>[] = [];
    if (sessionIds.length > 0) {
      conversationOrClauses.push({ sessionId: { $in: sessionIds } });
    }
    if (emails.length > 0) {
      conversationOrClauses.push(
        { "metadata.customer.email": { $in: emails } },
        { "metadata.senderEmail": { $in: emails } },
      );
    }
    if (phones.length > 0) {
      conversationOrClauses.push(
        { "metadata.customer.phone": { $in: phones } },
        { "metadata.visitorPhone": { $in: phones } },
      );
    }

    // Query matching conversations and pending conflicts in parallel
    const [conversations, pendingConflicts] = await Promise.all([
      conversationOrClauses.length > 0
        ? Conversation.find({
            organizationId: orgObjectId,
            $or: conversationOrClauses,
          })
            .select(
              "_id sessionId status subject channel tags updatedAt metadata.source metadata.customer.email metadata.customer.phone metadata.senderEmail metadata.visitorPhone",
            )
            .sort({ updatedAt: -1 })
            .lean()
        : Promise.resolve<Array<Record<string, any>>>([]),
      ContactConflict.find({
        organizationId: orgObjectId,
        status: "pending",
        contactId: { $in: contactIds },
      }).lean(),
    ]);

    type ListedConversation = (typeof conversations)[number];
    const convIds = conversations.map((c) => c._id);
    // Find only the earliest message content per conversation via aggregation
    const firstMessages =
      convIds.length > 0
        ? await Message.aggregate<{ _id: Types.ObjectId; content: string }>([
            {
              $match: {
                organizationId: orgObjectId,
                conversationId: { $in: convIds },
              },
            },
            { $sort: { createdAt: 1 } },
            {
              $group: {
                _id: "$conversationId",
                content: { $first: "$content" },
              },
            },
          ])
        : [];

    const firstMessageMap = new Map<string, string>();
    for (const msg of firstMessages) {
      firstMessageMap.set(msg._id.toString(), msg.content);
    }

    // Index conversations by sessionId, email, and phone for O(1) lookup per contact
    const convsBySession = new Map<string, ListedConversation[]>();
    const convsByEmail = new Map<string, ListedConversation[]>();
    const convsByPhone = new Map<string, ListedConversation[]>();

    const pushToMap = (
      map: Map<string, ListedConversation[]>,
      key: string,
      conv: ListedConversation,
    ) => {
      const list = map.get(key);
      if (list) list.push(conv);
      else map.set(key, [conv]);
    };

    for (const conv of conversations) {
      if (conv.sessionId) {
        pushToMap(convsBySession, conv.sessionId, conv);
      }
      const convEmail =
        conv.metadata?.customer?.email || conv.metadata?.senderEmail;
      if (typeof convEmail === "string" && convEmail) {
        pushToMap(convsByEmail, convEmail.toLowerCase(), conv);
      }
      const convPhone =
        conv.metadata?.customer?.phone || conv.metadata?.visitorPhone;
      if (typeof convPhone === "string" && convPhone) {
        pushToMap(convsByPhone, convPhone, conv);
      }
    }

    const getContactConversations = (contact: any) => {
      const matched = new Map<string, ListedConversation>();
      if (contact.sessionId) {
        for (const conv of convsBySession.get(contact.sessionId) || []) {
          matched.set(conv._id.toString(), conv);
        }
      }
      if (contact.email) {
        for (const conv of convsByEmail.get(contact.email.toLowerCase()) || []) {
          matched.set(conv._id.toString(), conv);
        }
      }
      if (contact.phone) {
        for (const conv of convsByPhone.get(contact.phone) || []) {
          matched.set(conv._id.toString(), conv);
        }
      }
      return Array.from(matched.values());
    };

    const conflictsMap = new Map<string, any[]>();
    for (const c of pendingConflicts) {
      const cId = c.contactId.toString();
      if (!conflictsMap.has(cId)) {
        conflictsMap.set(cId, []);
      }
      conflictsMap.get(cId)!.push({
        id: c._id.toString(),
        field: c.field,
        currentValue: c.currentValue,
        proposedValue: c.proposedValue,
        conversationId: c.conversationId.toString(),
        createdAt: c.createdAt.toISOString(),
      });
    }

    let items = contacts.map((contact) => {
      const contactConversations = getContactConversations(contact);
      const contactConflicts = conflictsMap.get(contact._id.toString()) || [];

      const convListItems = contactConversations.map((conv) => {
        const firstMsg =
          firstMessageMap.get(conv._id.toString()) ||
          conv.subject ||
          "Conversation context is still syncing.";
        return {
          id: conv._id.toString(),
          status: conv.status,
          lastMessage: firstMsg,
          channel: conv.channel || conv.metadata?.source || "widget",
          updatedAt: conv.updatedAt.toISOString(),
        };
      });

      const convTags = contactConversations.flatMap((c) => c.tags || []);

      // Combine contact's tags and all associated conversation tags
      const combinedTags = [...(contact.tags || []), ...convTags];

      // Normalize (lowercase, trimmed) and deduplicate
      const aggregatedTags = Array.from(
        new Set(
          combinedTags
            .map((tag) =>
              String(tag || "")
                .trim()
                .toLowerCase(),
            )
            .filter(Boolean),
        ),
      );

      let lastActivityAt = contact.lastActivityAt || contact.updatedAt;
      if (contactConversations.length > 0) {
        const maxUpdated = new Date(
          Math.max(
            ...contactConversations.map((c) => new Date(c.updatedAt).getTime()),
          ),
        );
        if (maxUpdated > lastActivityAt) {
          lastActivityAt = maxUpdated;
        }
      }

      const rawIntegrationSources = Array.isArray(
        (contact.metadata as any)?.leadSources,
      )
        ? ((contact.metadata as any).leadSources as Array<{
          provider?: string;
          formId?: string;
          formName?: string;
          receivedAt?: Date | string;
        }>)
        : [];
      const integrationSources = Array.from(
        new Map(
          rawIntegrationSources
            .filter((source) => source.provider && source.formId)
            .sort(
              (left, right) =>
                new Date(left.receivedAt || 0).getTime() -
                new Date(right.receivedAt || 0).getTime(),
            )
            .map((source) => {
              const provider = source.provider!;
              const formId = source.formId!;
              const value = {
                provider,
                providerLabel:
                  provider === "google_forms"
                    ? "Google Forms"
                    : provider === "facebook_lead_ads"
                      ? "Facebook Lead Ads"
                      : provider,
                formId,
                formName: source.formName || "Unknown form",
                receivedAt: source.receivedAt
                  ? new Date(source.receivedAt).toISOString()
                  : null,
              };
              return [`${provider}:${formId}`, value] as const;
            }),
        ).values(),
      ).sort(
        (left, right) =>
          new Date(right.receivedAt || 0).getTime() -
          new Date(left.receivedAt || 0).getTime(),
      );

      return {
        id: contact._id.toString(),
        sessionId: contact.sessionId,
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        emails: contact.emails?.length
          ? contact.emails
          : contact.email
            ? [{ value: contact.email, type: "work" }]
            : [],
        phones: contact.phones?.length
          ? contact.phones
          : contact.phone
            ? [{ value: contact.phone, type: "work" }]
            : [],
        company: (contact.accountId as any)?.name || contact.company,
        account:
          contact.accountId && typeof contact.accountId === "object"
            ? {
              id: String((contact.accountId as any)._id),
              name: (contact.accountId as any).name,
              website: (contact.accountId as any).website || "",
              industry: (contact.accountId as any).industry || "",
            }
            : null,
        tags: aggregatedTags,
        source: contact.source,
        lifecycleStage: normalizeLifecycle(contact.lifecycleStage),
        owner:
          contact.ownerId && typeof contact.ownerId === "object"
            ? {
              id: String((contact.ownerId as any)._id),
              name: (contact.ownerId as any).name || "Unknown member",
              email: (contact.ownerId as any).email || "",
            }
            : null,
        acquisitionSource: contact.acquisitionSource || "unknown",
        integrationSources,
        preferredChannel: contact.preferredChannel || null,
        nextFollowUpAt: contact.nextFollowUpAt?.toISOString() || null,
        lastContactedAt: contact.lastContactedAt?.toISOString() || null,
        lastInteractionAt: [
          contact.lastContactedAt?.getTime() || 0,
          ...contactConversations.map((conversation) => new Date(conversation.updatedAt).getTime()),
        ].reduce((latest, value) => Math.max(latest, value), 0) || null,
        customFields: serializeCustomFields(contact.customFields),
        notes: (contact.notes || []).map((note: any) => ({
          id: note.id,
          author: note.author,
          content: note.content,
          pinned: Boolean(note.pinned),
          createdAt: new Date(note.createdAt).toISOString(),
        })),
        timelineItems: (contact.timelineItems || []).map((item: any) => ({
          id: item.id,
          type: item.type,
          title: item.title,
          content: item.content || "",
          fileName: item.fileName || "",
          fileKey: item.fileKey || "",
          mimeType: item.mimeType || "",
          size: item.size || 0,
          activityType: item.activityType,
          startAt: item.startAt
            ? new Date(item.startAt).toISOString()
            : undefined,
          endAt: item.endAt ? new Date(item.endAt).toISOString() : undefined,
          priority: item.priority,
          status: item.status,
          location: item.location || "",
          videoCallUrl: item.videoCallUrl || "",
          author: item.author,
          createdAt: new Date(item.createdAt).toISOString(),
        })),
        conversations: convListItems,
        conflicts: contactConflicts,
        insights: {
          summary: contact.insights?.summary || "No insights yet.",
          sentiment: contact.insights?.sentiment || "neutral",
          topics: contact.insights?.topics || [],
        },
        conversationCount: contactConversations.length,
        lastActivity: lastActivityAt.toISOString(),
        createdAt: (contact.createdAt || contact.updatedAt).toISOString(),
        updatedAt: (contact.updatedAt || contact.createdAt).toISOString(),
      };
    });

    if (options.tags?.length) {
      const selectedTags = new Set(
        options.tags.map((tag) => tag.trim().toLowerCase()),
      );
      items = items.filter((contact) =>
        contact.tags.some((tag) => selectedTags.has(tag.toLowerCase())),
      );
    }

    if (options.organization?.trim()) {
      const term = options.organization.trim().toLowerCase();
      items = items.filter((contact) => (contact.company || "").toLowerCase().includes(term));
    }

    if (hasCustomFieldFilter) {
      items = items.filter((contact) =>
        String(contact.customFields[options.customFieldKey!] ?? "") === options.customFieldValue,
      );
    }

    if (options.interactionRange) {
      if (options.interactionRange === "never") {
        items = items.filter((contact) => contact.lastInteractionAt === null);
      } else {
        const days = { "7d": 7, "30d": 30, "90d": 90 }[options.interactionRange];
        const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
        items = items.filter((contact) => contact.lastInteractionAt !== null && contact.lastInteractionAt >= cutoff);
      }
    }

    if (options.activityRange) {
      const hoursByRange = { "24h": 24, "7d": 168, "30d": 720, "90d": 2160 };
      const cutoff =
        Date.now() - hoursByRange[options.activityRange] * 60 * 60 * 1000;
      items = items.filter(
        (contact) => new Date(contact.lastActivity).getTime() >= cutoff,
      );
    }

    if (options.conversationRange) {
      items = items.filter((contact) => {
        if (options.conversationRange === "1-2") {
          return (
            contact.conversationCount >= 1 && contact.conversationCount <= 2
          );
        }
        if (options.conversationRange === "3-10") {
          return (
            contact.conversationCount >= 3 && contact.conversationCount <= 10
          );
        }
        return contact.conversationCount >= 10;
      });
    }

    items.sort((left, right) => {
      if (options.sort === "name") return left.name.localeCompare(right.name);
      if (options.sort === "conversations") {
        return right.conversationCount - left.conversationCount;
      }
      if (options.sort === "created") {
        return (
          new Date(right.createdAt).getTime() -
          new Date(left.createdAt).getTime()
        );
      }
      return (
        new Date(right.lastActivity).getTime() -
        new Date(left.lastActivity).getTime()
      );
    });

    if (canPaginateInDb && totalFromDb !== null) {
      const totalPages = Math.max(Math.ceil(totalFromDb / limit), 1);
      return {
        contacts: items,
        total: totalFromDb,
        page: resolvedPageFromDb,
        limit,
        totalPages,
      };
    }

    const total = items.length;
    const totalPages = Math.max(Math.ceil(total / limit), 1);
    const resolvedPage = Math.min(page, totalPages);
    const start = (resolvedPage - 1) * limit;
    return {
      contacts: items.slice(start, start + limit),
      total,
      page: resolvedPage,
      limit,
      totalPages,
    };
  }

  private async validateOwner(
    organizationId: string,
    ownerId?: string | null,
  ): Promise<void> {
    if (!ownerId) return;
    const membership = await Membership.exists({
      organizationId: new Types.ObjectId(organizationId),
      userId: new Types.ObjectId(ownerId),
      inviteStatus: "accepted",
    });
    if (!membership)
      throw new Error("Contact owner must be an active organization member");
  }

  async listContactOwners(organizationId: string): Promise<any[]> {
    const memberships = await Membership.find({
      organizationId: new Types.ObjectId(organizationId),
      inviteStatus: "accepted",
    })
      .populate("userId", "name email isActive")
      .sort({ role: 1, createdAt: 1 })
      .lean();

    return memberships
      .filter((membership: any) => membership.userId?.isActive !== false)
      .map((membership: any) => ({
        id: String(membership.userId._id),
        name: membership.userId.name || membership.userId.email,
        email: membership.userId.email,
        role: membership.role,
      }));
  }

  async createContact(
    organizationId: string,
    data: ContactWriteInput,
    source: "agent" | "admin" | "owner",
  ): Promise<any> {
    await this.validateOwner(organizationId, data.ownerId);
    const customFields = await metadataService.validateContactFields(
      organizationId, data.customFields || {},
    );

    const account = data.accountId
      ? await Account.findOne({
        _id: new Types.ObjectId(data.accountId),
        organizationId: new Types.ObjectId(organizationId),
        archivedAt: null,
      })
      : null;
    if (data.accountId && !account) throw new Error("Company not found");

    const tags = (data.tags || [])
      .map(normalizeTag)
      .filter(Boolean);
    await metadataService.ensureTags(organizationId, tags);
    const emails = (data.emails || [])
      .map((item) => ({
        value: item.value.trim().toLowerCase(),
        type: item.type,
      }))
      .filter((item) => item.value);
    const phones = (data.phones || [])
      .map((item) => ({ value: item.value.trim(), type: item.type }))
      .filter((item) => item.value);
    const primaryEmail = emails[0]?.value || data.email?.trim().toLowerCase();
    const primaryPhone = phones[0]?.value || data.phone?.trim();
    const contact = await Contact.create({
      organizationId: new Types.ObjectId(organizationId),
      sessionId: `manual:${randomUUID()}`,
      name: data.name?.trim(),
      ...(primaryEmail ? { email: primaryEmail } : {}),
      ...(primaryPhone ? { phone: primaryPhone } : {}),
      emails,
      phones,
      ...(account?.name
        ? { company: account.name, accountId: account._id }
        : data.company?.trim()
          ? { company: data.company.trim() }
          : {}),
      tags,
      source,
      lifecycleStage: data.lifecycleStage || "new",
      ownerId: data.ownerId ? new Types.ObjectId(data.ownerId) : null,
      acquisitionSource: data.acquisitionSource || "manual",
      preferredChannel: data.preferredChannel || null,
      nextFollowUpAt: data.nextFollowUpAt
        ? new Date(data.nextFollowUpAt)
        : null,
      manualNextFollowUpAt: data.nextFollowUpAt
        ? new Date(data.nextFollowUpAt)
        : null,
      lastContactedAt: data.lastContactedAt
        ? new Date(data.lastContactedAt)
        : null,
      lastActivityAt: new Date(),
      customFields,
    });

    return contact;
  }

  async upsertFromAI(input: UpsertFromAIInput) {
    const { organizationId, conversationId } = input;

    if (!Types.ObjectId.isValid(conversationId)) {
      throw new Error("Invalid conversationId");
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      organizationId,
    });

    if (!conversation) {
      throw new Error("Conversation not found for organization");
    }

    const sessionId = conversation.sessionId || `conv:${conversationId}`;
    const existingName = "";
    const existingEmail = "";

    const resolvedName = (
      input.name ||
      existingName ||
      "Anonymous User"
    ).trim();
    const resolvedEmail = (input.email || existingEmail || "")
      .trim()
      .toLowerCase();
    const resolvedPhone = (input.phone || "").trim();
    const normalizedTopics = (input.topics || [])
      .map((topic) => String(topic || "").trim())
      .filter(Boolean)
      .slice(0, 20);
    const sentiment =
      input.sentiment &&
        ["positive", "neutral", "negative"].includes(input.sentiment)
        ? input.sentiment
        : undefined;
    const note = (input.note || "").trim();
    const company = (input.company || "").trim();
    const conversationChannel = String(
      conversation.channel || conversation.metadata?.source || "unknown",
    )
      .toLowerCase()
      .replace(/_channel$/, "");
    const supportedChannels = ["widget", "email", "whatsapp", "telegram", "slack", "discord"];
    const acquisitionSource = supportedChannels.includes(conversationChannel)
      ? conversationChannel
      : "unknown";

    const conversationUpdate: Record<string, unknown> = {
      "metadata.contactCapturedByAIAt": new Date(),
      "metadata.contactCapturedByAI": true,
      "metadata.analyzed": true,
      "metadata.analyzedAt": new Date(),
      "metadata.insights": {
        summary: input.summary || "No insights yet.",
        sentiment: sentiment || "neutral",
        topics: normalizedTopics,
      },
    };

    if (resolvedEmail) {
      conversationUpdate["metadata.senderEmail"] = resolvedEmail;
    }
    conversationUpdate["metadata.senderName"] = resolvedName;
    if (resolvedPhone) {
      conversationUpdate["metadata.visitorPhone"] = resolvedPhone;
    }

    await Conversation.updateOne(
      { _id: conversationId },
      { $set: conversationUpdate },
    );

    const orgObjectId = new Types.ObjectId(organizationId);

    // 1. Find target contact to update (prioritize email to merge returning sessions, fallback to sessionId)
    let contactDoc = null;
    if (resolvedEmail) {
      contactDoc = await Contact.findOne({
        organizationId: orgObjectId,
        email: resolvedEmail,
      });
    }
    if (!contactDoc) {
      contactDoc = await Contact.findOne({
        organizationId: orgObjectId,
        sessionId,
      });
    }

    // Do not create a Contact document for anonymous conversations (no existing contact and no email/phone)
    if (!contactDoc && !resolvedEmail && !resolvedPhone) {
      logger.debug(
        `[upsertFromAI] Conversation ${conversationId} is anonymous and has no existing contact. Skipping contact creation.`,
      );
      return;
    }

    // 2. Determine proposed fields and detect conflicts against target contact details
    let finalName = resolvedName;
    let finalPhone = resolvedPhone;
    let finalCompany = company;

    if (contactDoc) {
      // Check Name mismatch
      if (
        resolvedName &&
        resolvedName !== "Anonymous User" &&
        contactDoc.name &&
        contactDoc.name !== "Anonymous User" &&
        contactDoc.name !== resolvedName
      ) {
        finalName = contactDoc.name; // Retain current
        const exists = await ContactConflict.findOne({
          contactId: contactDoc._id,
          field: "name",
          proposedValue: resolvedName,
          status: "pending",
        });
        if (!exists) {
          await ContactConflict.create({
            organizationId: orgObjectId,
            contactId: contactDoc._id,
            field: "name",
            currentValue: contactDoc.name,
            proposedValue: resolvedName,
            conversationId: new Types.ObjectId(conversationId),
            status: "pending",
          });
        }
      } else if (!contactDoc.name || contactDoc.name === "Anonymous User") {
        finalName = resolvedName || contactDoc.name;
      } else {
        finalName = contactDoc.name;
      }

      // Check Phone mismatch
      if (
        resolvedPhone &&
        contactDoc.phone &&
        contactDoc.phone !== resolvedPhone
      ) {
        finalPhone = contactDoc.phone; // Retain current
        const exists = await ContactConflict.findOne({
          contactId: contactDoc._id,
          field: "phone",
          proposedValue: resolvedPhone,
          status: "pending",
        });
        if (!exists) {
          await ContactConflict.create({
            organizationId: orgObjectId,
            contactId: contactDoc._id,
            field: "phone",
            currentValue: contactDoc.phone,
            proposedValue: resolvedPhone,
            conversationId: new Types.ObjectId(conversationId),
            status: "pending",
          });
        }
      } else {
        finalPhone = resolvedPhone || contactDoc.phone || "";
      }

      // Check Company mismatch
      if (company && contactDoc.company && contactDoc.company !== company) {
        finalCompany = contactDoc.company; // Retain current
        const exists = await ContactConflict.findOne({
          contactId: contactDoc._id,
          field: "company",
          proposedValue: company,
          status: "pending",
        });
        if (!exists) {
          await ContactConflict.create({
            organizationId: orgObjectId,
            contactId: contactDoc._id,
            field: "company",
            currentValue: contactDoc.company,
            proposedValue: company,
            conversationId: new Types.ObjectId(conversationId),
            status: "pending",
          });
        }
      } else {
        finalCompany = company || contactDoc.company || "";
      }
    }

    const query = contactDoc
      ? { _id: contactDoc._id }
      : { organizationId: orgObjectId, sessionId };

    const systemNotes = [];
    if (note) {
      systemNotes.push({
        id: `note-${Date.now()}`,
        author: "AI Assistant",
        content: note,
        createdAt: new Date(),
      });
    }

    const contact = await Contact.findOneAndUpdate(
      query,
      {
        $set: {
          organizationId: orgObjectId,
          sessionId,
          conversationId,
          name: finalName,
          ...(resolvedEmail ? { email: resolvedEmail } : {}),
          ...(finalPhone ? { phone: finalPhone } : {}),
          ...(finalCompany ? { company: finalCompany } : {}),
          ...(sentiment || input.summary || normalizedTopics.length > 0
            ? {
              insights: {
                summary: input.summary || "No insights yet.",
                sentiment: sentiment || "neutral",
                topics: normalizedTopics,
              },
            }
            : {}),
          source: "ai",
          lastActivityAt: new Date(),
          metadata: {
            updatedBy: "ai_tool",
            conversationId,
          },
        },
        $setOnInsert: {
          lifecycleStage: "new",
          acquisitionSource,
          preferredChannel:
            acquisitionSource === "unknown" ? null : acquisitionSource,
        },
        ...(systemNotes.length > 0
          ? {
            $push: {
              notes: {
                $each: systemNotes,
                $position: 0,
              },
            },
          }
          : {}),
      },
      { upsert: true, returnDocument: "after", runValidators: true },
    ).lean();

    if (!contact) {
      throw new Error("Failed to upsert contact");
    }

    let savedTags = contact.tags || [];
    try {
      await metadataService.applyAiTags(organizationId, contact._id.toString(), conversationId, input.tags);
      const refreshed = await Contact.findById(contact._id).select("tags").lean();
      savedTags = refreshed?.tags || savedTags;
    } catch (error) {
      logger.warn("AI contact tagging failed", { error, organizationId, conversationId });
    }

    return {
      id: contact._id.toString(),
      sessionId: contact.sessionId,
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      company: contact.company,
      tags: savedTags,
      source: contact.source,
      lifecycleStage: normalizeLifecycle(contact.lifecycleStage),
      owner: null,
      acquisitionSource: contact.acquisitionSource || "unknown",
      preferredChannel: contact.preferredChannel || null,
      nextFollowUpAt: contact.nextFollowUpAt?.toISOString() || null,
      lastContactedAt: contact.lastContactedAt?.toISOString() || null,
      notes: (contact.notes || []).map((note: any) => ({
        id: note.id,
        author: note.author,
        content: note.content,
        pinned: Boolean(note.pinned),
        createdAt: new Date(note.createdAt).toISOString(),
      })),
      conversations: (contact.conversations || []).map((conversation: any) => ({
        id: conversation.id,
        status: conversation.status,
        lastMessage: conversation.lastMessage,
        channel:
          conversation.channel || conversation.metadata?.source || "widget",
        updatedAt: new Date(conversation.updatedAt).toISOString(),
      })),
      insights: {
        summary: contact.insights?.summary || "No insights yet.",
        sentiment: contact.insights?.sentiment || "neutral",
        topics: contact.insights?.topics || [],
      },
      createdAt: (
        contact.createdAt ||
        contact.updatedAt ||
        new Date()
      ).toISOString(),
      updatedAt: (
        contact.updatedAt ||
        contact.createdAt ||
        new Date()
      ).toISOString(),
    };
  }

  async deleteContacts(
    organizationId: string,
    ids: string[],
  ): Promise<{ deletedCount: number }> {
    const objectIds = ids.map((id) => new Types.ObjectId(id));
    const result = await Contact.deleteMany({
      organizationId: new Types.ObjectId(organizationId),
      _id: { $in: objectIds },
    });

    // Delete associated contact conflicts to avoid orphaned data
    try {
      await ContactConflict.deleteMany({
        organizationId: new Types.ObjectId(organizationId),
        contactId: { $in: objectIds },
      });
    } catch (err: any) {
      logger.warn(
        `[deleteContacts] Failed to delete associated contact conflicts: ${err.message}`,
      );
    }

    return { deletedCount: result.deletedCount || 0 };
  }

  async bulkAddTags(
    organizationId: string,
    ids: string[],
    tags: string[],
  ): Promise<{ modifiedCount: number }> {
    const normalizedTags = [...new Set(tags.map(normalizeTag).filter(Boolean))];
    await metadataService.ensureTags(organizationId, normalizedTags);
    const objectIds = ids.map((id) => new Types.ObjectId(id));
    const result = await Contact.updateMany(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: { $in: objectIds },
      },
      {
        $addToSet: {
          tags: {
            $each: normalizedTags,
          },
        },
      },
    );
    return { modifiedCount: result.modifiedCount || 0 };
  }

  async addNote(
    organizationId: string,
    contactId: string,
    author: string,
    content: string,
  ): Promise<any> {
    const note = {
      id: `note-${Date.now()}`,
      author,
      content,
      createdAt: new Date(),
    };
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      {
        $push: { notes: { $each: [note], $position: 0 } },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw new Error("Contact not found");
    return note;
  }

  async updateNote(
    organizationId: string,
    contactId: string,
    noteId: string,
    input: { content?: string; pinned?: boolean },
  ): Promise<any> {
    const setFields: Record<string, unknown> = {};
    if (input.content !== undefined)
      setFields["notes.$.content"] = input.content;
    if (input.pinned !== undefined) setFields["notes.$.pinned"] = input.pinned;
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
        "notes.id": noteId,
      },
      { $set: setFields },
      { returnDocument: "after" },
    ).lean();

    if (!updated) throw new Error("Contact note not found");

    const note = updated.notes.find((item) => item.id === noteId);
    if (!note) throw new Error("Contact note not found");

    return {
      id: note.id,
      author: note.author,
      content: note.content,
      pinned: Boolean(note.pinned),
      createdAt: new Date(note.createdAt).toISOString(),
    };
  }

  async deleteNote(
    organizationId: string,
    contactId: string,
    noteId: string,
  ): Promise<void> {
    const result = await Contact.updateOne(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
        "notes.id": noteId,
      },
      {
        $pull: { notes: { id: noteId } },
      },
    );

    if (result.modifiedCount === 0) throw new Error("Contact note not found");
  }

  async addTimelineItem(
    organizationId: string,
    contactId: string,
    author: string,
    input: {
      type: "file" | "document";
      title: string;
      fileName: string;
      fileKey: string;
      mimeType?: string;
      size?: number;
    },
  ): Promise<any> {
    const item = {
      id: `timeline-${randomUUID()}`,
      ...input,
      author,
      createdAt: new Date(),
    };
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      {
        $push: { timelineItems: { $each: [item], $position: 0 } },
        $set: { lastActivityAt: item.createdAt },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw new Error("Contact not found");
    return item;
  }

  async addActivity(
    organizationId: string,
    contactId: string,
    author: string,
    input: {
      title: string;
      content?: string;
      activityType: "call" | "meeting" | "task" | "deadline" | "lunch";
      startAt: string;
      endAt: string;
      priority: "none" | "low" | "medium" | "normal" | "high";
      status: "scheduled" | "done";
      location?: string;
      videoCallUrl?: string;
    },
  ): Promise<any> {
    const item = {
      id: `timeline-${randomUUID()}`,
      type: "activity" as const,
      ...input,
      startAt: new Date(input.startAt),
      endAt: new Date(input.endAt),
      author,
      createdAt: new Date(),
    };
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      {
        $push: { timelineItems: { $each: [item], $position: 0 } },
        $set: { lastActivityAt: item.createdAt },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw new Error("Contact not found");
    return item;
  }

  async updateTimelineItem(
    organizationId: string,
    contactId: string,
    itemId: string,
    content: string,
  ): Promise<any> {
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
        timelineItems: {
          $elemMatch: { id: itemId, type: { $in: ["file", "document"] } },
        },
      },
      {
        $set: {
          "timelineItems.$[item].content": content,
          lastActivityAt: new Date(),
        },
      },
      {
        arrayFilters: [{ "item.id": itemId }],
        returnDocument: "after",
        runValidators: true,
      },
    );
    if (!updated) throw new Error("Contact file not found");
    return updated.timelineItems.find((item) => item.id === itemId);
  }

  async deleteTimelineItem(
    organizationId: string,
    contactId: string,
    itemId: string,
    type?: "activity" | "file",
  ): Promise<void> {
    const allowedTypes =
      type === "activity" ? ["activity"] : ["file", "document"];
    const result = await Contact.updateOne(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
        timelineItems: {
          $elemMatch: { id: itemId, type: { $in: allowedTypes } },
        },
      },
      { $pull: { timelineItems: { id: itemId } } },
    );
    if (result.modifiedCount === 0)
      throw new Error(
        type === "activity"
          ? "Contact activity not found"
          : "Contact file not found",
      );
  }

  async updateActivity(
    organizationId: string,
    contactId: string,
    activityId: string,
    input: {
      title: string;
      content?: string;
      activityType: "call" | "meeting" | "task" | "deadline" | "lunch";
      startAt: string;
      endAt: string;
      priority: "none" | "low" | "medium" | "normal" | "high";
      status: "scheduled" | "done";
      location?: string;
      videoCallUrl?: string;
    },
  ): Promise<any> {
    const fields: Record<string, unknown> = { lastActivityAt: new Date() };
    Object.entries({
      ...input,
      startAt: new Date(input.startAt),
      endAt: new Date(input.endAt),
    }).forEach(([key, value]) => {
      fields[`timelineItems.$[activity].${key}`] = value;
    });
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
        timelineItems: { $elemMatch: { id: activityId, type: "activity" } },
      },
      { $set: fields },
      {
        arrayFilters: [
          { "activity.id": activityId, "activity.type": "activity" },
        ],
        returnDocument: "after",
        runValidators: true,
      },
    );
    if (!updated) throw new Error("Contact activity not found");
    return updated.timelineItems.find((item) => item.id === activityId);
  }

  async updateActivityStatus(
    organizationId: string,
    contactId: string,
    activityId: string,
    status: "scheduled" | "done",
  ): Promise<any> {
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
        timelineItems: { $elemMatch: { id: activityId, type: "activity" } },
      },
      {
        $set: {
          "timelineItems.$[activity].status": status,
          lastActivityAt: new Date(),
        },
      },
      {
        arrayFilters: [
          { "activity.id": activityId, "activity.type": "activity" },
        ],
        returnDocument: "after",
        runValidators: true,
      },
    );
    if (!updated) throw new Error("Contact activity not found");

    const activity = updated.timelineItems.find(
      (item) => item.id === activityId && item.type === "activity",
    );
    if (!activity || activity.status !== status) {
      throw new Error("Activity status was not persisted");
    }
    return activity;
  }

  async updateInsights(
    organizationId: string,
    contactId: string,
    insights: {
      summary: string;
      sentiment: "positive" | "neutral" | "negative";
      topics: string[];
    },
  ): Promise<any> {
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      { $set: { insights, lastActivityAt: new Date() } },
      { returnDocument: "after", runValidators: true },
    );
    if (!updated) throw new Error("Contact not found");
    return updated.insights;
  }

  async sendContactEmail(
    organizationId: string,
    contactId: string,
    author: string,
    input: { subject: string; body: string; html?: string; from?: string },
  ): Promise<any> {
    const contact = await Contact.findOne({
      organizationId: new Types.ObjectId(organizationId),
      _id: new Types.ObjectId(contactId),
    });
    if (!contact) throw new Error("Contact not found");
    if (!contact.email)
      throw new Error("Contact does not have an email address");

    const channel = await Channel.findOne({
      organizationId: new Types.ObjectId(organizationId),
      type: "email",
      isActive: true,
      "config.email.verificationStatus": "verified",
    });
    if (!channel)
      throw new Error(
        "Connect and verify an email channel before sending email",
      );

    const result = await ChannelService.sendViaChannel(
      organizationId,
      channel._id.toString(),
      {
        to: contact.email,
        subject: input.subject,
        body: input.body,
        html: input.html || undefined,
        from: input.from || undefined,
      },
    );
    const item = {
      id: `timeline-${randomUUID()}`,
      type: "email" as const,
      title: input.subject,
      content: input.html || input.body,
      author,
      createdAt: new Date(),
    };
    await Contact.updateOne(
      { _id: contact._id, organizationId: new Types.ObjectId(organizationId) },
      {
        $push: { timelineItems: { $each: [item], $position: 0 } },
        $set: {
          lastActivityAt: item.createdAt,
          lastContactedAt: item.createdAt,
        },
      },
    );
    return { ...item, messageId: result.messageId };
  }

  async addTag(
    organizationId: string,
    contactId: string,
    tag: string,
  ): Promise<string> {
    // Normalize: trim whitespace and lowercase so stored value matches UI display
    const cleanedTag = tag.trim().toLowerCase();
    if (!cleanedTag) throw new Error("Tag cannot be empty");
    await metadataService.ensureTags(organizationId, [cleanedTag]);
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      {
        $addToSet: { tags: cleanedTag },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw new Error("Contact not found");
    return cleanedTag;
  }

  async removeTag(
    organizationId: string,
    contactId: string,
    tag: string,
  ): Promise<void> {
    // Normalize the tag the same way it was stored: trim + lowercase
    const normalizedTag = tag.trim().toLowerCase();
    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      {
        $pull: { tags: normalizedTag, aiTags: normalizedTag },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw new Error("Contact not found");
  }

  async listPendingConflicts(organizationId: string): Promise<any[]> {
    const conflicts = await ContactConflict.find({
      organizationId: new Types.ObjectId(organizationId),
      status: "pending",
    })
      .populate("contactId", "name email phone company")
      .sort({ createdAt: -1 })
      .lean();

    return conflicts.map((c: any) => ({
      id: c._id.toString(),
      contactId: c.contactId?._id?.toString() || "",
      contactName: c.contactId?.name || "Unknown",
      contactEmail: c.contactId?.email || "",
      field: c.field,
      currentValue: c.currentValue,
      proposedValue: c.proposedValue,
      conversationId: c.conversationId.toString(),
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async resolveConflict(
    organizationId: string,
    conflictId: string,
    action: "apply" | "dismiss",
    agentName: string,
  ): Promise<void> {
    const conflict = await ContactConflict.findOne({
      _id: new Types.ObjectId(conflictId),
      organizationId: new Types.ObjectId(organizationId),
      status: "pending",
    });

    if (!conflict) {
      throw new Error("Conflict not found or already resolved");
    }

    if (action === "apply") {
      // Overwrite primary contact field
      const updateField = { [conflict.field]: conflict.proposedValue };
      const updatedContact = await Contact.findOneAndUpdate(
        {
          _id: conflict.contactId,
          organizationId: new Types.ObjectId(organizationId),
        },
        {
          $set: updateField,
        },
        { returnDocument: "after" },
      );
      if (!updatedContact) {
        throw new Error("Target contact not found");
      }

      // Mark other identical pending conflicts for this contact/field as resolved too
      await ContactConflict.updateMany(
        {
          contactId: conflict.contactId,
          field: conflict.field,
          status: "pending",
        },
        {
          $set: {
            status: "resolved",
            resolvedAt: new Date(),
            resolvedBy: agentName,
          },
        },
      );
    } else {
      // Dismiss
      conflict.status = "dismissed";
      conflict.resolvedAt = new Date();
      conflict.resolvedBy = agentName;
      await conflict.save();
    }
  }

  async updateContact(
    organizationId: string,
    contactId: string,
    data: ContactWriteInput,
  ): Promise<any> {
    await this.validateOwner(organizationId, data.ownerId);
    const existingContact = await Contact.findOne({
      organizationId: new Types.ObjectId(organizationId),
      _id: new Types.ObjectId(contactId),
    }).select("lifecycleStage customFields aiTags").lean();
    if (!existingContact) throw new Error("Contact not found");
    const {
      name,
      email,
      phone,
      emails,
      phones,
      company,
      accountId,
      tags,
      lifecycleStage,
      ownerId,
      acquisitionSource,
      preferredChannel,
      nextFollowUpAt,
      lastContactedAt,
      customFields,
    } = data;
    const updateFields: any = {};
    const normalizedExistingStage = normalizeLifecycle(existingContact.lifecycleStage);
    if (normalizedExistingStage !== existingContact.lifecycleStage) {
      updateFields.lifecycleStage = normalizedExistingStage;
    }
    const unsetFields: Record<string, 1> = {};
    if (name !== undefined) updateFields.name = name;
    if (email) updateFields.email = email.toLowerCase();
    else if (email === "") unsetFields.email = 1;
    if (phone) updateFields.phone = phone;
    else if (phone === "") unsetFields.phone = 1;
    if (emails !== undefined) {
      updateFields.emails = emails
        .map((item) => ({
          value: item.value.trim().toLowerCase(),
          type: item.type,
        }))
        .filter((item) => item.value);
      const primary = updateFields.emails[0]?.value;
      if (primary) updateFields.email = primary;
      else unsetFields.email = 1;
    }
    if (phones !== undefined) {
      updateFields.phones = phones
        .map((item) => ({ value: item.value.trim(), type: item.type }))
        .filter((item) => item.value);
      const primary = updateFields.phones[0]?.value;
      if (primary) updateFields.phone = primary;
      else unsetFields.phone = 1;
    }
    if (company !== undefined) updateFields.company = company;
    if (accountId !== undefined) {
      if (accountId) {
        const account = await Account.findOne({
          _id: new Types.ObjectId(accountId),
          organizationId: new Types.ObjectId(organizationId),
          archivedAt: null,
        });
        if (!account) throw new Error("Company not found");
        updateFields.accountId = account._id;
        updateFields.company = account.name;
      } else {
        updateFields.accountId = null;
      }
    }
    if (tags !== undefined) {
      updateFields.tags = tags
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean);
      updateFields.aiTags = (existingContact.aiTags || []).filter((tag) => updateFields.tags.includes(tag));
    }
    if (lifecycleStage !== undefined)
      updateFields.lifecycleStage = lifecycleStage;
    if (ownerId !== undefined) {
      updateFields.ownerId = ownerId ? new Types.ObjectId(ownerId) : null;
    }
    if (acquisitionSource !== undefined)
      updateFields.acquisitionSource = acquisitionSource;
    if (preferredChannel !== undefined)
      updateFields.preferredChannel = preferredChannel || null;
    if (nextFollowUpAt !== undefined) {
      updateFields.manualNextFollowUpAt = nextFollowUpAt
        ? new Date(nextFollowUpAt)
        : null;
      updateFields.nextFollowUpAt = updateFields.manualNextFollowUpAt;
    }
    if (lastContactedAt !== undefined) {
      updateFields.lastContactedAt = lastContactedAt
        ? new Date(lastContactedAt)
        : null;
    }
    if (customFields !== undefined) {
      updateFields.customFields = await metadataService.validateContactFields(
        organizationId, customFields, serializeCustomFields(existingContact.customFields),
      );
    }

    if (tags !== undefined) await metadataService.ensureTags(organizationId, updateFields.tags);

    const updated = await Contact.findOneAndUpdate(
      {
        organizationId: new Types.ObjectId(organizationId),
        _id: new Types.ObjectId(contactId),
      },
      {
        $set: updateFields,
        ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
      },
      { returnDocument: "after", runValidators: true },
    ).populate("ownerId", "name email");
    if (!updated) throw new Error("Contact not found");

    if (nextFollowUpAt !== undefined) {
      const opportunities = await CrmRecord.find({
        organizationId: new Types.ObjectId(organizationId),
        contactId: new Types.ObjectId(contactId),
      })
        .select("activities")
        .lean();
      const pendingDates = opportunities.flatMap((opportunity) =>
        (opportunity.activities || [])
          .filter(
            (activity) =>
              activity.type === "planned" &&
              !activity.completedAt &&
              activity.dueAt,
          )
          .map((activity) => new Date(activity.dueAt!)),
      );
      if (nextFollowUpAt) pendingDates.push(new Date(nextFollowUpAt));
      updated.nextFollowUpAt = pendingDates.length
        ? new Date(Math.min(...pendingDates.map((date) => date.getTime())))
        : null;
      await updated.save();
    }

    return updated;
  }
}
