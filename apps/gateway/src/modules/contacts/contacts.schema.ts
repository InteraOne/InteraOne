import Joi from "joi";

const lifecycleStage = Joi.string().valid(
  "new",
  "prospect",
  "customer",
  "churned",
);
const fieldOptions = Joi.array().items(Joi.string().trim().max(80).required()).max(30).unique();
const contactChannel = Joi.string().valid(
  "widget",
  "email",
  "whatsapp",
  "telegram",
  "slack",
  "discord",
  "phone",
);
const acquisitionSource = Joi.string().valid(
  "widget",
  "email",
  "whatsapp",
  "telegram",
  "slack",
  "discord",
  "phone",
  "qr",
  "manual",
  "facebook_lead_ads",
  "google_forms",
  "unknown",
);

export const contactsSchema = {
  listContactsQuery: Joi.object({
    q: Joi.string().trim().max(200).allow(""),
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(300),
    lifecycleStage,
    acquisitionSource,
    ownerId: Joi.alternatives().try(Joi.string().hex().length(24), Joi.string().valid("unassigned")),
    organization: Joi.string().trim().max(160),
    customFieldKey: Joi.string().pattern(/^[a-z][a-z0-9_]{0,39}$/),
    customFieldValue: Joi.string().max(500),
    interactionRange: Joi.string().valid("7d", "30d", "90d", "never"),
    followUp: Joi.string().valid("overdue", "upcoming"),
    tags: Joi.string().trim().max(500).allow(""),
    activityRange: Joi.string().valid("24h", "7d", "30d", "90d"),
    conversationRange: Joi.string().valid("1-2", "3-10", "10+"),
    sort: Joi.string().valid("name", "recent", "conversations", "created"),
  }).and("customFieldKey", "customFieldValue"),

  createTag: Joi.object({ name: Joi.string().trim().max(40).required() }),
  renameTag: Joi.object({ name: Joi.string().trim().max(40).required() }),
  aiTaggingLimits: Joi.object({
    maxWorkspaceTags: Joi.number().integer().min(0).max(500),
    maxTagsPerContact: Joi.number().integer().min(0).max(100),
    maxNewTagsPerConversation: Joi.number().integer().min(0).max(20),
  }).min(1).options({ stripUnknown: true }),
  createField: Joi.object({
    key: Joi.string().pattern(/^[a-z][a-z0-9_]{0,39}$/).required(),
    label: Joi.string().trim().max(80).required(),
    type: Joi.string().valid("text", "number", "date", "boolean", "select").required(),
    required: Joi.boolean().default(false),
    options: fieldOptions.default([]),
  }),
  updateField: Joi.object({
    label: Joi.string().trim().max(80),
    required: Joi.boolean(),
    options: fieldOptions,
  }).min(1),

  createContact: Joi.object({
    name: Joi.string().trim().max(120).required(),
    email: Joi.string().email().allow(""),
    phone: Joi.string().trim().max(40).allow(""),
    emails: Joi.array()
      .items(
        Joi.object({
          value: Joi.string().trim().email().required(),
          type: Joi.string()
            .valid("work", "home", "mobile", "other")
            .required(),
        }),
      )
      .max(10),
    phones: Joi.array()
      .items(
        Joi.object({
          value: Joi.string().trim().max(40).required(),
          type: Joi.string()
            .valid("work", "home", "mobile", "other")
            .required(),
        }),
      )
      .max(10),
    company: Joi.string().trim().max(160).allow(""),
    accountId: Joi.string().hex().length(24).allow(null, ""),
    tags: Joi.array().items(Joi.string().trim().max(40)).max(20),
    lifecycleStage,
    ownerId: Joi.string().hex().length(24).allow(null, ""),
    acquisitionSource,
    preferredChannel: contactChannel.allow(null, ""),
    nextFollowUpAt: Joi.date().iso().allow(null, ""),
    lastContactedAt: Joi.date().iso().allow(null, ""),
    customFields: Joi.object().max(100),
  }),

  upsertFromAI: Joi.object({
    organizationId: Joi.string().required(),
    conversationId: Joi.string().required(),
    name: Joi.string().trim().max(120),
    email: Joi.string().email(),
    phone: Joi.string().trim().max(40),
    company: Joi.string().trim().max(120),
    // Tag suggestions are best effort and must never reject the contact write.
    tags: Joi.any(),
    note: Joi.string().trim().max(2000),
    sentiment: Joi.string().valid("positive", "neutral", "negative"),
    summary: Joi.string().trim().max(4000),
    topics: Joi.array().items(Joi.string().trim().max(80)).max(20),
  }),

  deleteContacts: Joi.object({
    ids: Joi.array().items(Joi.string().required()).min(1).required(),
  }),

  bulkAddTags: Joi.object({
    ids: Joi.array().items(Joi.string().required()).min(1).required(),
    tags: Joi.array()
      .items(Joi.string().trim().max(40).required())
      .min(1)
      .required(),
  }),

  addNote: Joi.object({
    content: Joi.string().trim().max(2000).required(),
  }),

  updateNote: Joi.object({
    content: Joi.string().trim().max(2000),
    pinned: Joi.boolean(),
  }).or("content", "pinned"),

  addTimelineItem: Joi.object({
    type: Joi.string().valid("file", "document").required(),
    title: Joi.string().trim().max(300).required(),
    fileName: Joi.string().trim().max(300).required(),
    fileKey: Joi.string().trim().max(1000).required(),
    mimeType: Joi.string().trim().max(200).allow(""),
    size: Joi.number().integer().min(0),
  }),

  addActivity: Joi.object({
    title: Joi.string().trim().max(300).required(),
    content: Joi.string().allow("").max(20000),
    activityType: Joi.string()
      .valid("call", "meeting", "task", "deadline", "lunch")
      .required(),
    startAt: Joi.date().iso().required(),
    endAt: Joi.date().iso().min(Joi.ref("startAt")).required(),
    priority: Joi.string()
      .valid("none", "low", "medium", "normal", "high")
      .required(),
    status: Joi.string().valid("scheduled", "done").required(),
    location: Joi.string().trim().max(500).allow(""),
    videoCallUrl: Joi.string().uri().max(1000).allow(""),
  }),

  updateActivityStatus: Joi.object({
    status: Joi.string().valid("scheduled", "done").required(),
  }),

  updateActivity: Joi.object({
    title: Joi.string().trim().max(300).required(),
    content: Joi.string().allow("").max(20000),
    activityType: Joi.string()
      .valid("call", "meeting", "task", "deadline", "lunch")
      .required(),
    startAt: Joi.date().iso().required(),
    endAt: Joi.date().iso().min(Joi.ref("startAt")).required(),
    priority: Joi.string()
      .valid("none", "low", "medium", "normal", "high")
      .required(),
    status: Joi.string().valid("scheduled", "done").required(),
    location: Joi.string().trim().max(500).allow(""),
    videoCallUrl: Joi.string().uri().max(1000).allow(""),
  }),

  updateTimelineItem: Joi.object({
    content: Joi.string().allow("").max(20000).required(),
  }),

  updateInsights: Joi.object({
    summary: Joi.string().trim().max(4000).required(),
    sentiment: Joi.string().valid("positive", "neutral", "negative").required(),
    topics: Joi.array().items(Joi.string().trim().max(100)).max(20).required(),
  }),

  sendContactEmail: Joi.object({
    subject: Joi.string().trim().max(300).required(),
    body: Joi.string().trim().max(20000).required(),
    html: Joi.string().max(50000).allow(""),
    from: Joi.string().email().allow(""),
  }),

  addTag: Joi.object({
    tag: Joi.string().trim().max(40).required(),
  }),

  resolveConflict: Joi.object({
    action: Joi.string().valid("apply", "dismiss").required(),
  }),

  updateContact: Joi.object({
    name: Joi.string().trim().max(120),
    email: Joi.string().email().allow(""),
    phone: Joi.string().trim().max(40).allow(""),
    emails: Joi.array()
      .items(
        Joi.object({
          value: Joi.string().trim().email().required(),
          type: Joi.string()
            .valid("work", "home", "mobile", "other")
            .required(),
        }),
      )
      .max(10),
    phones: Joi.array()
      .items(
        Joi.object({
          value: Joi.string().trim().max(40).required(),
          type: Joi.string()
            .valid("work", "home", "mobile", "other")
            .required(),
        }),
      )
      .max(10),
    company: Joi.string().trim().max(160).allow(""),
    accountId: Joi.string().hex().length(24).allow(null, ""),
    tags: Joi.array().items(Joi.string().trim().max(40)).max(20),
    lifecycleStage,
    ownerId: Joi.string().hex().length(24).allow(null, ""),
    acquisitionSource,
    preferredChannel: contactChannel.allow(null, ""),
    nextFollowUpAt: Joi.date().iso().allow(null, ""),
    lastContactedAt: Joi.date().iso().allow(null, ""),
    customFields: Joi.object().max(100),
  })
    .min(1)
    .options({ stripUnknown: true }),
};
