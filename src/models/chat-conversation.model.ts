import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CHAT_CONVERSATION_STATUSES,
  type ChatConversationStatus,
} from '@/constants/chatbot';

export interface ChatConversationFlagsSubdoc {
  offTopic: boolean;
  injectionAttempt: boolean;
  unanswered: boolean;
  abusive: boolean;
}

export interface ChatConversationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  visitorId: string;
  sessionId: string;
  status: ChatConversationStatus;
  startedAt: Date;
  lastMessageAt: Date;
  messageCount: number;
  pageUrl: string;
  referrer: string;
  device: 'mobile' | 'tablet' | 'desktop';
  countryCode: string;
  ipHash: string;
  userAgentHash: string;
  consentAt: Date | null;
  queryId: string | null;
  rating: number | null;
  flags: ChatConversationFlagsSubdoc;
  summary: string | null;
  tags: string[];
  flagged: boolean;
  reviewed: boolean;
  notes: string;
  firstQuestionSnippet: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const flagsSubSchema = new Schema<ChatConversationFlagsSubdoc>(
  {
    offTopic: { type: Boolean, default: false },
    injectionAttempt: { type: Boolean, default: false },
    unanswered: { type: Boolean, default: false },
    abusive: { type: Boolean, default: false },
  },
  { _id: false },
);

const chatConversationSchema = new Schema<ChatConversationDocument>(
  {
    visitorId: { type: String, required: true, trim: true, maxlength: 120, index: true },
    sessionId: { type: String, required: true, trim: true, maxlength: 120, unique: true },
    status: {
      type: String,
      enum: CHAT_CONVERSATION_STATUSES,
      default: 'active',
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    messageCount: { type: Number, default: 0, min: 0 },
    pageUrl: { type: String, default: '/', trim: true, maxlength: 300 },
    referrer: { type: String, default: '', trim: true, maxlength: 500 },
    device: {
      type: String,
      enum: ['mobile', 'tablet', 'desktop'],
      default: 'desktop',
    },
    countryCode: { type: String, default: 'XX', trim: true, maxlength: 16 },
    ipHash: { type: String, required: true, trim: true, maxlength: 128 },
    userAgentHash: { type: String, default: '', trim: true, maxlength: 128 },
    consentAt: { type: Date, default: null },
    queryId: { type: String, default: null, trim: true, maxlength: 120 },
    rating: { type: Number, default: null, min: 1, max: 5 },
    flags: { type: flagsSubSchema, default: () => ({}) },
    summary: { type: String, default: null, maxlength: 2000 },
    tags: { type: [String], default: [] },
    flagged: { type: Boolean, default: false, index: true },
    reviewed: { type: Boolean, default: false, index: true },
    notes: { type: String, default: '', maxlength: 4000 },
    firstQuestionSnippet: { type: String, default: '', maxlength: 300 },
    // Dynamic per-document TTL computed from ChatbotSettings.retentionDays; messages cleaned via daily cron.
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  },
  {
    collection: 'chat_conversations',
    timestamps: true,
  },
);

chatConversationSchema.index({ visitorId: 1, lastMessageAt: -1 });
chatConversationSchema.index({ lastMessageAt: -1 });
chatConversationSchema.index({ status: 1, lastMessageAt: -1 });
chatConversationSchema.index({ ipHash: 1 });
chatConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ChatConversationModel: Model<ChatConversationDocument> =
  (mongoose.models.ChatConversation as Model<ChatConversationDocument>) ||
  mongoose.model<ChatConversationDocument>('ChatConversation', chatConversationSchema);
