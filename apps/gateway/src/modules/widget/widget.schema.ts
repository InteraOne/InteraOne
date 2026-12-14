import Joi from "joi";

const widgetPatternValues = [
  "paper-sculpture",
  "architectural-forms",
  "conversation-canvas",
  "origami",
  "editorial-collage",
  "ink-and-grain",
  "digital-mosaic",
  "kinetic-ribbons",
  "constellation",
  "signature-emblem",
] as const;

const pageRuleSchema = Joi.string()
  .trim()
  .min(1)
  .max(2048)
  .custom((value, helpers) => {
    if (/\s/.test(value)) {
      return helpers.error("any.invalid");
    }

    try {
      if (/^https?:\/\//i.test(value)) {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          return helpers.error("any.invalid");
        }
        return value;
      }

      if (value.startsWith("/") && !value.startsWith("//")) {
        new URL(value, "https://example.com");
        return value;
      }
    } catch {
      return helpers.error("any.invalid");
    }

    return helpers.error("any.invalid");
  }, "page URL or path validation")
  .messages({
    "any.invalid": "Hidden pages must be http(s) URLs or paths starting with /",
  });

const appearanceSchema = Joi.object({
  position: Joi.string().valid("bottom-left", "bottom-center", "bottom-right").optional(),
  logoUrl: Joi.string().trim().max(2048).allow("").pattern(/^https?:\/\/\S+$/i).optional(),
  theme: Joi.string().valid("dark", "light").required(),
  primaryColor: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/).optional(),
  welcomeMessage: Joi.string().min(1).max(500).required(),
  pattern: Joi.string().valid(...widgetPatternValues).optional().default("paper-sculpture"),
}).options({ stripUnknown: true });

const behaviorSchema = Joi.object({
  showWidget: Joi.boolean().default(true),
  showOnlyOnSelectedPages: Joi.boolean().default(false),
  allowedPageRules: Joi.array().items(pageRuleSchema).max(50).default([]),
  autoOpen: Joi.boolean().required(),
  showOnMobile: Joi.boolean().required(),
  showOnDesktop: Joi.boolean().required(),
});

const aiSchema = Joi.object({
  enabled: Joi.boolean().required(),
  fallbackToAgent: Joi.boolean().required(),
});

const conversationSchema = Joi.object({
  collectUserInfo: Joi.object({
    name: Joi.boolean().required(),
    email: Joi.boolean().required(),
    phone: Joi.boolean(),
  }).required(),
});

const featuresSchema = Joi.object({
  endUserDomAccess: Joi.boolean().required(),
});

const suggestionSchema = Joi.object({
  text: Joi.string().trim().min(1).max(200).required(),
  showOutside: Joi.boolean().default(true),
  faqId: Joi.string().trim().max(64).allow("", null).optional(),
}).options({ stripUnknown: true });

export const widgetSchema = {
  addDomain: Joi.object({
    domain: Joi.string().trim().min(1).max(256).required(),
    includeSubdomains: Joi.boolean().default(true),
  }).options({ stripUnknown: true }),

  updateDomain: Joi.object({
    domain: Joi.string().trim().min(1).max(256),
    includeSubdomains: Joi.boolean(),
  })
    .or("domain", "includeSubdomains")
    .options({ stripUnknown: true }),

  domainParams: Joi.object({
    domainId: Joi.alternatives()
      .try(Joi.string().valid("legacy"), Joi.string().hex().length(24))
      .required(),
  }),

  createWidget: Joi.object({
    displayName: Joi.string().min(1).max(50).required(),
    appearance: appearanceSchema,
    behavior: behaviorSchema,
    ai: aiSchema,
    conversation: conversationSchema,
    features: featuresSchema,
    suggestions: Joi.array().items(suggestionSchema).max(3).optional(),
    verifiedDomain: Joi.string().trim().max(256).optional().allow("", null),
  }).options({ stripUnknown: true }),

  updateWidget: Joi.object({
    displayName: Joi.string().min(1).max(50),
    appearance: appearanceSchema,
    behavior: behaviorSchema,
    ai: aiSchema,
    conversation: conversationSchema,
    features: featuresSchema,
    suggestions: Joi.array().items(suggestionSchema).max(3).optional(),
    verifiedDomain: Joi.string().trim().max(256).optional().allow("", null),
    _id: Joi.string().optional(),
    userId: Joi.string().optional(),
    createdAt: Joi.date().optional(),
    updatedAt: Joi.date().optional(),
    __v: Joi.number().optional(),
  }).options({ stripUnknown: true }),

  createConversation: Joi.object({
    InteraOnePublicKey: Joi.string().required(),
    message: Joi.string().required(),
    sessionId: Joi.string().required(),
    source: Joi.string().max(50).required(),
    visitorName: Joi.string().trim().max(120).allow("", null),
    visitorEmail: Joi.string().trim().max(254).allow("", null),
  }).options({ stripUnknown: true }),

  qrScan: Joi.object({
    publicKey: Joi.string().required(),
  }).options({ stripUnknown: true }),
};
