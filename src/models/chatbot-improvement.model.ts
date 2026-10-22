import mongoose, { Schema, type Model } from 'mongoose';

export interface ChatbotImprovementDocument {
  _id: mongoose.Types.ObjectId;
  conversationId: string;
  messageId: string;
  visitorQuestion: string;
  wrongAnswer: string;
  suggestedAnswer: string;
  notes: string;
  status: 'open' | 'resolved';
  createdBy: string;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const chatbotImprovementSchema = new Schema<ChatbotImprovementDocument>(
  {
    conversationId: { type: String, required: true, trim: true, maxlength: 120, index: true },
    messageId: { type: String, required: true, trim: true, maxlength: 120, index: true },
    visitorQuestion: { type: String, required: true, trim: true, maxlength: 1000 },
    wrongAnswer: { type: String, required: true, trim: true, maxlength: 4000 },
    suggestedAnswer: { type: String, default: '', trim: true, maxlength: 4000 },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['open', 'resolved'],
      default: 'open',
      index: true,
    },
    createdBy: { type: String, default: '', trim: true, maxlength: 160 },
    resolvedAt: { type: Date, default: null },
  },
  {
    collection: 'chatbot_improvements',
    timestamps: true,
  },
);

chatbotImprovementSchema.index({ status: 1, createdAt: -1 });

export const ChatbotImprovementModel: Model<ChatbotImprovementDocument> =
  (mongoose.models.ChatbotImprovement as Model<ChatbotImprovementDocument>) ||
  mongoose.model<ChatbotImprovementDocument>('ChatbotImprovement', chatbotImprovementSchema);
