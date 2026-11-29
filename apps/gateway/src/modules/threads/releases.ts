import { Schema, model } from "mongoose";

const schema = new Schema(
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
schema.index({ organizationId: 1, publishedAt: -1, _id: -1 });

export const ThreadRelease = model("ThreadRelease", schema);
