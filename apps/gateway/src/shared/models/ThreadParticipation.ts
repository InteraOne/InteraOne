import mongoose, { Document, Schema, Types } from "mongoose";

export interface IThreadParticipation extends Document {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  conversationId: Types.ObjectId;
  owner: string;
  seenAt?: Date;
  notificationEmail?: string;
  following: boolean;
  muted: boolean;
  voted: boolean;
}

const threadParticipationSchema = new Schema<IThreadParticipation>({
  organizationId: { type: Schema.Types.ObjectId, required: true },
  conversationId: { type: Schema.Types.ObjectId, required: true },
  owner: { type: String, required: true },
  seenAt: Date,
  notificationEmail: String,
  following: { type: Boolean, default: false },
  muted: { type: Boolean, default: false },
  voted: { type: Boolean, default: false },
});

threadParticipationSchema.index(
  { organizationId: 1, owner: 1, conversationId: 1 },
  { unique: true },
);
threadParticipationSchema.index({ organizationId: 1, conversationId: 1, voted: 1 });

export const ThreadParticipation = mongoose.model<IThreadParticipation>(
  "ThreadParticipation",
  threadParticipationSchema,
);
