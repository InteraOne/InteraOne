import mongoose, { Document, Schema, Types } from "mongoose";

export type ThreadReleaseKind = "release" | "improvement" | "fix";

export interface IThreadRelease extends Document {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  title: string;
  description: string;
  kind: ThreadReleaseKind;
  linkedThreadIds: Types.ObjectId[];
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const threadReleaseSchema = new Schema<IThreadRelease>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, required: true, trim: true, maxlength: 12000 },
    kind: {
      type: String,
      enum: ["release", "improvement", "fix"],
      required: true,
    },
    linkedThreadIds: [{ type: Schema.Types.ObjectId, ref: "Conversation" }],
    publishedAt: Date,
  },
  { timestamps: true },
);

threadReleaseSchema.index({ organizationId: 1, publishedAt: -1, _id: -1 });

export const ThreadRelease = mongoose.model<IThreadRelease>(
  "ThreadRelease",
  threadReleaseSchema,
);
