import Joi from "joi";
import { AppError } from "@shared/core/errors";
import { escapeRegex } from "@shared/utils/regex";
import { categories } from "./threads.access";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
  REACTION_EMOJIS,
  RELEASE_KINDS,
} from "./threads.constants";

const OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i;

export const threadNotFoundError = () => new AppError("Thread not found", 404);

export function parseThreadObjectId(value: unknown): string {
  if (typeof value !== "string" || !OBJECT_ID_REGEX.test(value)) {
    throw threadNotFoundError();
  }
  return value;
}

export function buildSubjectSearchFilter(q: unknown): Record<string, unknown> {
  if (!q) return {};
  if (typeof q !== "string" || q.length > 100) {
    throw new AppError("Search is too long", 400);
  }
  return {
    subject: {
      $regex: escapeRegex(q),
      $options: "i",
    },
  };
}

export function parseThreadPage(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isInteger(n) || n < 0 || n > 10000) {
    throw new AppError("Invalid page", 400);
  }
  return n;
}

export const threadsSchema = {
  settings: Joi.object({
    enabled: Joi.boolean().strict().required(),
    aiEnabled: Joi.boolean().strict().required(),
    title: Joi.string().trim().allow("").max(80).required(),
    logoUrl: Joi.string()
      .uri({ scheme: ["https", "http"] })
      .max(2048)
      .allow("")
      .required(),
    logoKey: Joi.string().trim().max(1024).allow("").optional(),
    accent: Joi.string()
      .pattern(/^#[0-9a-f]{6}$/i)
      .required(),
  }),

  release: Joi.object({
    title: Joi.string().trim().max(180).required(),
    description: Joi.string().trim().max(12000).required(),
    kind: Joi.string()
      .valid(...RELEASE_KINDS)
      .required(),
    linkedThreadIds: Joi.array()
      .items(Joi.string().hex().length(24))
      .max(20)
      .default([]),
    published: Joi.boolean().strict().required(),
  }),

  announcement: Joi.object({
    title: Joi.string().trim().max(180).required(),
    text: Joi.string().trim().max(12000).required(),
  }),

  attachment: Joi.object({
    fileName: Joi.string().max(180).required(),
    mimeType: Joi.string()
      .valid(...ALLOWED_ATTACHMENT_MIME_TYPES)
      .required(),
    size: Joi.number()
      .integer()
      .min(1)
      .max(MAX_ATTACHMENT_SIZE_BYTES)
      .required(),
  }),

  replyEdit: Joi.object({
    text: Joi.string().trim().max(12000).required(),
  }),

  reaction: Joi.object({
    emoji: Joi.string()
      .valid(...REACTION_EMOJIS)
      .required(),
    reacted: Joi.boolean().strict().required(),
  }),

  replyBody: Joi.object({
    text: Joi.string().trim().allow("").max(12000).default(""),
    attachments: Joi.array().items(Joi.string().max(1024)).max(5).default([]),
    replyToId: Joi.string().hex().length(24).optional(),
  }).custom((value, helpers) => {
    if (!value.text && (!value.attachments || value.attachments.length === 0)) {
      return helpers.error("any.custom", {
        message: "Write a reply or attach a file",
      });
    }
    return value;
  }),

  createThread: Joi.object({
    text: Joi.string().trim().max(12000).required(),
    attachments: Joi.array().items(Joi.string().max(1024)).max(5).default([]),
    replyToId: Joi.string().hex().length(24).optional(),
    title: Joi.string().trim().max(180).required(),
    category: Joi.string()
      .valid(...categories)
      .required(),
  }),
};
