import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CONTACT_QUERY_STATUSES,
  CONTACT_SUBJECTS,
  QUERY_REPLY_STATUSES,
  type ContactQueryStatusValue,
  type ContactSubjectValue,
  type QueryReplyStatusValue,
} from '@/constants/contact';

export interface QueryAttachmentSubdoc {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  mode: 'cloudinary' | 'direct';
  url?: string;
}

export interface QueryReplySubdoc {
  id: string;
  subject: string;
  body: string;
  cc: string[];
  bcc: string[];
  attachments: QueryAttachmentSubdoc[];
  scheduledFor?: Date | null;
  sentAt?: Date | null;
  messageId?: string | null;
  status: QueryReplyStatusValue;
  error?: string | null;
  createdAt: Date;
}

export interface QueryDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  subject: ContactSubjectValue;
  message: string;
  status: ContactQueryStatusValue;
  starred: boolean;
  tags: string[];
  notes: string;
  replies: QueryReplySubdoc[];
  blocked: boolean;
  readAt?: Date | null;
  source: 'home' | 'contact-page' | 'chatbot';
  conversationId?: string | null;
  ipHash: string;
  userAgent: string;
  spamScore: number;
  createdAt: Date;
  updatedAt: Date;
}

const queryAttachmentSubSchema = new Schema<QueryAttachmentSubdoc>(
  {
    filename: { type: String, required: true, trim: true, maxlength: 160 },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    sizeBytes: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: ['cloudinary', 'direct'], required: true },
    url: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: false },
);

const queryReplySubSchema = new Schema<QueryReplySubdoc>(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    body: { type: String, required: true, maxlength: 10_000 },
    cc: { type: [String], default: [] },
    bcc: { type: [String], default: [] },
    attachments: { type: [queryAttachmentSubSchema], default: [] },
    scheduledFor: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    messageId: { type: String, default: null, maxlength: 240 },
    status: {
      type: String,
      enum: QUERY_REPLY_STATUSES,
      default: 'sent',
    },
    error: { type: String, default: null, maxlength: 500 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const queryMongooseSchema = new Schema<QueryDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
      index: true,
    },
    phone: { type: String, default: '', trim: true, maxlength: 32 },
    subject: { type: String, enum: CONTACT_SUBJECTS, required: true, index: true },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    status: {
      type: String,
      enum: CONTACT_QUERY_STATUSES,
      default: 'new',
      index: true,
    },
    starred: { type: Boolean, default: false, index: true },
    tags: { type: [String], default: [] },
    notes: { type: String, default: '', maxlength: 4000 },
    replies: { type: [queryReplySubSchema], default: [] },
    blocked: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    source: {
      type: String,
      enum: ['home', 'contact-page', 'chatbot'],
      default: 'home',
    },
    conversationId: { type: String, default: null, trim: true, maxlength: 120, index: true },
    ipHash: { type: String, required: true, index: true },
    userAgent: { type: String, default: '', maxlength: 300 },
    spamScore: { type: Number, default: 0, min: 0, max: 100 },
  },
  {
    collection: 'queries',
    timestamps: true,
  },
);

queryMongooseSchema.index({ status: 1, createdAt: -1 });
queryMongooseSchema.index({ starred: 1, createdAt: -1 });
queryMongooseSchema.index({ blocked: 1, email: 1 });
queryMongooseSchema.index({ ipHash: 1, createdAt: -1 });

export const QueryModel: Model<QueryDocument> =
  (mongoose.models.Query as Model<QueryDocument>) ||
  mongoose.model<QueryDocument>('Query', queryMongooseSchema);
