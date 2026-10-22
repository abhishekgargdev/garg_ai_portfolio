import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface ChatbotKnowledgeDocument extends Document {
  _id: mongoose.Types.ObjectId;
  question: string;
  answer: string;
  tags: string[];
  active: boolean;
  visibility: 'public';
  createdAt: Date;
  updatedAt: Date;
}

const chatbotKnowledgeSchema = new Schema<ChatbotKnowledgeDocument>(
  {
    question: { type: String, required: true, trim: true, maxlength: 280 },
    answer: { type: String, required: true, trim: true, maxlength: 2000 },
    tags: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true },
    visibility: { type: String, enum: ['public'], default: 'public' },
  },
  {
    collection: 'chatbot_knowledge',
    timestamps: true,
  },
);

chatbotKnowledgeSchema.index(
  { question: 'text', answer: 'text', tags: 'text' },
  { weights: { question: 5, tags: 3, answer: 2 }, name: 'chatbot_knowledge_text_idx' },
);
chatbotKnowledgeSchema.index({ active: 1, visibility: 1 });

export const ChatbotKnowledgeModel: Model<ChatbotKnowledgeDocument> =
  (mongoose.models.ChatbotKnowledge as Model<ChatbotKnowledgeDocument>) ||
  mongoose.model<ChatbotKnowledgeDocument>('ChatbotKnowledge', chatbotKnowledgeSchema);
