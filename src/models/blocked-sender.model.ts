import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface BlockedSenderDocument extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  reason: string;
  blockedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const blockedSenderMongooseSchema = new Schema<BlockedSenderDocument>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      maxlength: 160,
      index: true,
    },
    reason: { type: String, default: 'Blocked from admin queries inbox', trim: true, maxlength: 240 },
    blockedBy: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
  },
  {
    collection: 'blocked_senders',
    timestamps: true,
  },
);

export const BlockedSenderModel: Model<BlockedSenderDocument> =
  (mongoose.models.BlockedSender as Model<BlockedSenderDocument>) ||
  mongoose.model<BlockedSenderDocument>('BlockedSender', blockedSenderMongooseSchema);
