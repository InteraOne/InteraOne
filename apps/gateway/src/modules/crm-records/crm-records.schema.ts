import Joi from "joi";

const stageId = Joi.string()
  .trim()
  .lowercase()
  .max(64)
  .pattern(/^[a-z0-9][a-z0-9-]*$/);

const pipelineStage = Joi.object({
  id: stageId.required(),
  label: Joi.string().trim().max(60).required(),
  color: Joi.string()
    .valid("slate", "blue", "violet", "amber", "orange", "emerald", "rose")
    .required(),
  type: Joi.string().valid("open", "won", "lost").required(),
  order: Joi.number().integer().min(0).required(),
});

export const crmRecordsSchema = {
  create: Joi.object({
    contactId: Joi.string().hex().length(24).allow(null, ""),
    primaryContactId: Joi.string().hex().length(24).allow(null, ""),
    accountId: Joi.string().hex().length(24).allow(null, ""),
    title: Joi.string().trim().max(160).required(),
    labels: Joi.array().items(Joi.string().trim().max(60)).max(20),
    sourceOrigin: Joi.string().trim().max(120).allow(""),
    sourceChannel: Joi.string().trim().max(120).allow(""),
    sourceChannelId: Joi.string().trim().max(160).allow(""),
    company: Joi.string().trim().max(160).allow(""),
    value: Joi.number().min(0).default(0),
    currency: Joi.string().valid("USD", "INR", "EUR", "GBP").default("USD"),
    stage: stageId,
    ownerId: Joi.string().hex().length(24).allow(null, ""),
    expectedCloseAt: Joi.date().iso().allow(null, ""),
    nextAction: Joi.string().trim().max(500).allow(""),
    customFields: Joi.object().max(100),
  }).or("contactId", "primaryContactId", "accountId"),
  update: Joi.object({
    title: Joi.string().trim().max(160),
    labels: Joi.array().items(Joi.string().trim().max(60)).max(20),
    sourceOrigin: Joi.string().trim().max(120).allow(""),
    sourceChannel: Joi.string().trim().max(120).allow(""),
    sourceChannelId: Joi.string().trim().max(160).allow(""),
    company: Joi.string().trim().max(160).allow(""),
    primaryContactId: Joi.string().hex().length(24).allow(null, ""),
    accountId: Joi.string().hex().length(24).allow(null, ""),
    value: Joi.number().min(0),
    currency: Joi.string().valid("USD", "INR", "EUR", "GBP"),
    ownerId: Joi.string().hex().length(24).allow(null, ""),
    expectedCloseAt: Joi.date().iso().allow(null, ""),
    nextAction: Joi.string().trim().max(500).allow(""),
    customFields: Joi.object().max(100),
  })
    .min(1)
    .options({ stripUnknown: true }),
  updateStage: Joi.object({
    stage: stageId.required(),
  }),
  updateColor: Joi.object({
    color: Joi.string()
      .valid(
        "slate",
        "red",
        "orange",
        "amber",
        "yellow",
        "cyan",
        "blue",
        "violet",
        "pink",
        "emerald",
      )
      .required(),
  }),
  move: Joi.object({
    stage: stageId.required(),
    position: Joi.number().integer().min(0).required(),
  }),
  updateNextAction: Joi.object({
    nextAction: Joi.string().trim().max(500).allow("").required(),
  }),
  addActivity: Joi.object({
    content: Joi.string().trim().max(2000).required(),
    dueAt: Joi.date().iso().allow(null, ""),
    durationMinutes: Joi.number().integer().min(5).max(1440).default(60),
    category: Joi.string()
      .valid("todo", "email", "call", "meeting", "document")
      .default("todo"),
    customFields: Joi.object().max(100),
  }),
  updateActivity: Joi.object({
    content: Joi.string().trim().max(2000),
    dueAt: Joi.date().iso().allow(null, ""),
    durationMinutes: Joi.number().integer().min(5).max(1440),
    category: Joi.string().valid(
      "todo",
      "email",
      "call",
      "meeting",
      "document",
    ),
    customFields: Joi.object().max(100),
  }).min(1),
  updatePriority: Joi.object({
    priority: Joi.number().integer().valid(1, 2, 3).required(),
  }),
  updatePipeline: Joi.object({
    name: Joi.string().trim().max(80).required(),
    stages: Joi.array()
      .items(pipelineStage)
      .min(3)
      .max(15)
      .unique("id")
      .custom((stages, helpers) => {
        const types = new Set(
          stages.map((stage: { type: string }) => stage.type),
        );
        if (!["open", "won", "lost"].every((type) => types.has(type))) {
          return helpers.error("any.custom", {
            message: "Pipeline requires open, won, and lost stage types",
          });
        }
        const labels = stages.map((stage: { label: string }) =>
          stage.label.trim().toLowerCase(),
        );
        if (new Set(labels).size !== labels.length) {
          return helpers.error("any.custom", {
            message: "Pipeline stage names must be unique",
          });
        }
        return stages;
      })
      .required(),
  }),
};
