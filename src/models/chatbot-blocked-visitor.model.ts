import mongoose, { Schema, type Model } from 'mongoose';

export interface ChatbotBlockedVisitorDocument {
  _id: mongoose.Types.ObjectId;
  type: 'visitorId' | 'ipHash';
  value: string;
  reason: string;
  blockedBy: string;
  createdAt: Date;
}

const chatbotBlockedVisitorSchema = new Schema<ChatbotBlockedVisitorDocument>(
  {
    type: {
      type: String,
      enum: ['visitorId', 'ipHash'],
      required: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    blockedBy: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'chatbot_blocked_visitors',
    timestamps: false,
  },
);

chatbotBlockedVisitorSchema.index({ type: 1, value: 1 }, { unique: true });
chatbotBlockedVisitorSchema.index({ createdAt: -1 });

export const ChatbotBlockedVisitorModel: Model<ChatbotBlockedVisitorDocument> =
  (mongoose.models.ChatbotBlockedVisitor as Model<ChatbotBlockedVisitorDocument>) ||
  mongoose.model<ChatbotBlockedVisitorDocument>(
    'ChatbotBlockedVisitor',
    chatbotBlockedVisitorSchema,
  );
