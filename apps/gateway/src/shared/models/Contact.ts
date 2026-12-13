import mongoose, { Document, Schema, Types } from "mongoose";
import { IOrganization } from "./Organization";

export type ContactSource =
  | "ai"
  | "widget"
  | "agent"
  | "owner"
  | "admin"
  | "integration";
export type ContactSentiment = "positive" | "neutral" | "negative";
export type ContactLifecycleStage =
  | "new"
  | "prospect"
  | "customer"
  | "churned";
export type ContactChannel =
  | "widget"
  | "email"
  | "whatsapp"
  | "telegram"
  | "slack"
  | "discord"
  | "phone";
export type ContactAcquisitionSource =
  | ContactChannel
  | "qr"
  | "manual"
  | "facebook_lead_ads"
  | "google_forms"
  | "unknown";

export interface IContactNote {
  id: string;
  author: string;
  content: string;
  pinned?: boolean;
  createdAt: Date;
}

export interface IContactTimelineItem {
  id: string;
  type: "email" | "file" | "document" | "activity";
  title: string;
  content?: string;
  fileName?: string;
  fileKey?: string;
  mimeType?: string;
  size?: number;
  activityType?: "call" | "meeting" | "task" | "deadline" | "lunch";
  startAt?: Date;
  endAt?: Date;
  priority?: "none" | "low" | "medium" | "normal" | "high";
  status?: "scheduled" | "done";
  location?: string;
  videoCallUrl?: string;
  author: string;
  createdAt: Date;
}

export interface IContactConversation {
  id: string;
  status: "open" | "resolved" | "closed";
  lastMessage: string;
  updatedAt: Date;
}

export interface IContactInsights {
  summary: string;
  sentiment: ContactSentiment;
  topics: string[];
}

export interface IContactMethod {
  value: string;
  type: "work" | "home" | "mobile" | "other";
}

export interface IContact extends Document {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId | IOrganization;
  sessionId: string;
  conversationId?: Types.ObjectId | null;
  accountId?: Types.ObjectId | null;
  name: string;
  email?: string;
  phone?: string;
  emails: IContactMethod[];
  phones: IContactMethod[];
  company?: string;
  tags: string[];
  aiTags?: string[];
  source: ContactSource;
  lifecycleStage: ContactLifecycleStage;
  ownerId?: Types.ObjectId | null;
  acquisitionSource: ContactAcquisitionSource;
  preferredChannel?: ContactChannel | null;
  manualNextFollowUpAt?: Date | null;
  nextFollowUpAt?: Date | null;
  lastContactedAt?: Date | null;
  lastActivityAt: Date;
  notes: IContactNote[];
  timelineItems: IContactTimelineItem[];
  conversations: IContactConversation[];
  insights: IContactInsights;
  metadata: Record<string, unknown>;
  customFields: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const contactSchema = new Schema<IContact>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    sessionId: { type: String, required: true, trim: true },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },
    accountId: {
      type: Schema.Types.ObjectId,
      ref: "Account",
      default: null,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true, maxlength: 40 },
    emails: {
      type: [
        new Schema<IContactMethod>(
          {
            value: {
              type: String,
              required: true,
              trim: true,
              lowercase: true,
            },
            type: {
              type: String,
              enum: ["work", "home", "mobile", "other"],
              default: "work",
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    phones: {
      type: [
        new Schema<IContactMethod>(
          {
            value: { type: String, required: true, trim: true, maxlength: 40 },
            type: {
              type: String,
              enum: ["work", "home", "mobile", "other"],
              default: "work",
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    company: { type: String, trim: true, maxlength: 160 },
    tags: [{ type: String, trim: true, maxlength: 40 }],
    aiTags: [{ type: String, trim: true, maxlength: 40 }],
    source: {
      type: String,
      enum: ["ai", "widget", "agent", "owner", "admin", "integration"],
      default: "ai",
    },
    lifecycleStage: {
      type: String,
      enum: ["new", "prospect", "customer", "churned"],
      default: "new",
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    acquisitionSource: {
      type: String,
      enum: [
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
      ],
      default: "unknown",
    },
    preferredChannel: {
      type: String,
      enum: ["widget", "email", "whatsapp", "telegram", "slack", "discord", "phone", null],
      default: null,
    },
    manualNextFollowUpAt: { type: Date, default: null },
    nextFollowUpAt: { type: Date, default: null },
    lastContactedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
    notes: [
      {
        id: { type: String, required: true },
        author: { type: String, required: true },
        content: { type: String, required: true },
        pinned: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    timelineItems: [
      {
        id: { type: String, required: true },
        type: {
          type: String,
          enum: ["email", "file", "document", "activity"],
          required: true,
        },
        title: { type: String, required: true, trim: true, maxlength: 300 },
        content: { type: String, maxlength: 20000 },
        fileName: { type: String, trim: true, maxlength: 300 },
        fileKey: { type: String, trim: true, maxlength: 1000 },
        mimeType: { type: String, trim: true, maxlength: 200 },
        size: { type: Number, min: 0 },
        activityType: {
          type: String,
          enum: ["call", "meeting", "task", "deadline", "lunch"],
        },
        startAt: { type: Date },
        endAt: { type: Date },
        priority: {
          type: String,
          enum: ["none", "low", "medium", "normal", "high"],
        },
        status: { type: String, enum: ["scheduled", "done"] },
        location: { type: String, trim: true, maxlength: 500 },
        videoCallUrl: { type: String, trim: true, maxlength: 1000 },
        author: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    conversations: [
      {
        id: { type: String, required: true },
        status: {
          type: String,
          enum: ["open", "resolved", "closed"],
          default: "open",
        },
        lastMessage: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
      },
    ],
    insights: {
      summary: { type: String, default: "No insights yet." },
      sentiment: {
        type: String,
        enum: ["positive", "neutral", "negative"],
        default: "neutral",
      },
      topics: [{ type: String, trim: true, maxlength: 60 }],
    },
    metadata: { type: Schema.Types.Mixed, default: {} },
    customFields: { type: Map, of: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

contactSchema.index({ organizationId: 1, sessionId: 1 }, { unique: true });
contactSchema.index(
  { organizationId: 1, email: 1 },
  { unique: true, sparse: true },
);
contactSchema.index({ organizationId: 1, lastActivityAt: -1 });
contactSchema.index({ organizationId: 1, lifecycleStage: 1 });
contactSchema.index({ organizationId: 1, tags: 1 });
contactSchema.index({ organizationId: 1, ownerId: 1, nextFollowUpAt: 1 });
contactSchema.index({ organizationId: 1, accountId: 1 });

export const Contact = mongoose.model<IContact>("Contact", contactSchema);
