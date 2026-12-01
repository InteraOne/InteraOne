import mongoose, { Document, Schema } from "mongoose";

export type ContactFieldType =
  | "text"
  | "number"
  | "date"
  | "boolean"
  | "select";

export interface IContactFieldDefinition extends Document {
  organizationId: mongoose.Types.ObjectId;
  key: string;
  label: string;
  type: ContactFieldType;
  required: boolean;
  options: string[];
  createdAt: Date;
  updatedAt: Date;
}

const contactFieldDefinitionSchema = new Schema<IContactFieldDefinition>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },
    key: {
      type: String,
      required: true,
      lowercase: true,
      match: /^[a-z][a-z0-9_]{0,39}$/,
    },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    type: {
      type: String,
      enum: ["text", "number", "date", "boolean", "select"],
      required: true,
    },
    required: { type: Boolean, default: false },
    options: [{ type: String, trim: true, maxlength: 80 }],
  },
  { timestamps: true },
);

contactFieldDefinitionSchema.index(
  { organizationId: 1, key: 1 },
  { unique: true },
);

export const ContactFieldDefinition = mongoose.model<IContactFieldDefinition>(
  "ContactFieldDefinition",
  contactFieldDefinitionSchema,
);
