import mongoose, { Document, Schema } from "mongoose";

export interface IContactTag extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  createdBy: "manual" | "ai";
  semanticKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const contactTagSchema = new Schema<IContactTag>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 40,
    },
    createdBy: { type: String, enum: ["manual", "ai"], default: "manual" },
    semanticKey: { type: String, trim: true },
  },
  { timestamps: true },
);

contactTagSchema.index({ organizationId: 1, name: 1 }, { unique: true });
contactTagSchema.index(
  { organizationId: 1, semanticKey: 1 },
  { unique: true, partialFilterExpression: { createdBy: "ai", semanticKey: { $exists: true } } },
);

export const ContactTag = mongoose.model<IContactTag>(
  "ContactTag",
  contactTagSchema,
);
