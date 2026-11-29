import mongoose, { Document, Schema, Types } from "mongoose";
import { IOrganization } from "./Organization";
import { DEFAULT_WIDGET_CONFIG } from "@shared/core/widget-default-config";

export interface IWidget extends Document {
  createdAt: Date;
  updatedAt: Date;
  organizationId: Types.ObjectId | IOrganization;
  displayName: string;
  logoUrl?: string;
  appearance: {
    position?: "bottom-left" | "bottom-center" | "bottom-right";
    theme: "dark" | "light";
    primaryColor?: string;
    welcomeMessage: string;
    logoUrl?: string;
    pattern?:
      | "paper-sculpture"
      | "architectural-forms"
      | "conversation-canvas"
      | "origami"
      | "editorial-collage"
      | "ink-and-grain"
      | "digital-mosaic"
      | "kinetic-ribbons"
      | "constellation"
      | "signature-emblem";
  };
  // backgroundColor removed, using theme only
  behavior: {
    showWidget: boolean;
    showOnlyOnSelectedPages: boolean;
    allowedPageRules: string[];
    autoOpen: boolean;
    showOnMobile: boolean;
    showOnDesktop: boolean;
  };
  ai: {
    enabled: boolean;
    fallbackToAgent: boolean;
  };
  conversation: {
    collectUserInfo: {
      name: boolean;
      email: boolean;
      phone?: boolean;
    };
  };
  features: {
    endUserDomAccess: boolean;
  };
  suggestions: Array<{
    text: string;
    showOutside: boolean;
    faqId?: string | null;
  }>;
  publicKey?: string;
  verifiedDomains: Array<{
    _id: Types.ObjectId;
    domain: string;
    verificationToken?: string | null;
    status: "pending" | "verified";
    includeSubdomains: boolean;
    verifiedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  // Temporary compatibility fields for widgets created before multi-domain support.
  verifiedDomain?: string;
  domainVerificationToken?: string;
  domainVerificationStatus?: "pending" | "verified" | null;
}

const VerifiedDomainSchema = new Schema(
  {
    domain: { type: String, required: true },
    verificationToken: { type: String, default: null },
    status: {
      type: String,
      enum: ["pending", "verified"],
      default: "pending",
      required: true,
    },
    includeSubdomains: { type: Boolean, default: true },
    verifiedAt: { type: Date, default: null },
  },
  { _id: true, timestamps: true },
);

const WidgetSchema = new Schema<IWidget>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      unique: true,
    },
    displayName: { type: String, required: true },
    logoUrl: { type: String, required: false, default: "" },
    appearance: {
      position: {
        type: String,
        enum: ["bottom-left", "bottom-center", "bottom-right"],
        default: DEFAULT_WIDGET_CONFIG.appearance.position,
      },
      theme: { type: String, enum: ["dark", "light"], default: "dark" },
      primaryColor: { type: String, default: DEFAULT_WIDGET_CONFIG.appearance.primaryColor },
      welcomeMessage: {
        type: String,
        default: DEFAULT_WIDGET_CONFIG.appearance.welcomeMessage,
      },
      logoUrl: { type: String, default: "" },
      pattern: {
        type: String,
        enum: [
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
        ],
        default: DEFAULT_WIDGET_CONFIG.appearance.pattern,
      },
    },
    // backgroundColor removed, using theme only
    behavior: {
      showWidget: { type: Boolean, default: true },
      showOnlyOnSelectedPages: { type: Boolean, default: false },
      allowedPageRules: { type: [String], default: [] },
      autoOpen: { type: Boolean, default: false },
      showOnMobile: { type: Boolean, default: true },
      showOnDesktop: { type: Boolean, default: true },
    },
    ai: {
      enabled: { type: Boolean, default: true },
      fallbackToAgent: { type: Boolean, default: true },
    },
    conversation: {
      collectUserInfo: {
        name: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        phone: { type: Boolean, default: false },
      },
    },
    features: {
      endUserDomAccess: { type: Boolean, default: false },
    },
    suggestions: {
      type: [
        {
          text: { type: String, required: true },
          showOutside: { type: Boolean, default: true },
          faqId: { type: String, default: null },
        },
      ],
      default: DEFAULT_WIDGET_CONFIG.suggestions,
    },
    publicKey: { type: String, default: null },
    verifiedDomains: { type: [VerifiedDomainSchema], default: [] },
    verifiedDomain: { type: String, default: null },
    domainVerificationToken: { type: String, default: null },
    domainVerificationStatus: {
      type: String,
      enum: ["pending", "verified", null],
      default: null,
    },
  },
  { timestamps: true },
);

export const Widget = mongoose.model<IWidget>("Widget", WidgetSchema);
