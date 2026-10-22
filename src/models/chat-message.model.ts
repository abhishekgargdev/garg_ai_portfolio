import mongoose, { Schema, type Model } from 'mongoose';
import {
  CHAT_FEEDBACK_VALUES,
  CHAT_MESSAGE_ROLES,
  type ChatFeedbackValue,
  type ChatMessageRole,
} from '@/constants/chatbot';
import type { ChatRichBlock, ChatSourceUsed, ChatToolCallRecord } from '@/types/chatbot';

export interface ChatMessageDocument {
  _id: mongoose.Types.ObjectId;
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  blocks: ChatRichBlock[];
  toolCalls: ChatToolCallRecord[];
  sourcesUsed: ChatSourceUsed[];
  quickReplies: string[];
  provider: string | null;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  latencyMs: number | null;
  feedback: ChatFeedbackValue | null;
  error: string | null;
  createdAt: Date;
}

const chatMessageSchema = new Schema<ChatMessageDocument>(
  {
    conversationId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    role: {
      type: String,
      enum: CHAT_MESSAGE_ROLES,
      required: true,
    },
    content: { type: String, default: '', maxlength: 8000 },
    blocks: { type: Schema.Types.Mixed, default: [] },
    toolCalls: { type: Schema.Types.Mixed, default: [] },
    sourcesUsed: { type: Schema.Types.Mixed, default: [] },
    quickReplies: { type: [String], default: [] },
    provider: { type: String, default: null, maxlength: 40 },
    model: { type: String, default: null, maxlength: 120 },
    tokensIn: { type: Number, default: null, min: 0 },
    tokensOut: { type: Number, default: null, min: 0 },
    latencyMs: { type: Number, default: null, min: 0 },
    feedback: {
      type: String,
      enum: [...CHAT_FEEDBACK_VALUES, null],
      default: null,
    },
    error: { type: String, default: null, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  {
    collection: 'chat_messages',
    timestamps: false,
  },
);

chatMessageSchema.index({ conversationId: 1, createdAt: 1 });
chatMessageSchema.index({ content: 'text' }, { name: 'chat_messages_content_text_idx' });
chatMessageSchema.index({ createdAt: -1 });

export const ChatMessageModel: Model<ChatMessageDocument> =
  (mongoose.models.ChatMessage as Model<ChatMessageDocument>) ||
  mongoose.model<ChatMessageDocument>('ChatMessage', chatMessageSchema);
