import mongoose, { Schema, type Model } from 'mongoose';
import {
  MAILBOX_ACCOUNT_STATUSES,
  MAILBOX_COLOR_TAGS,
  MAILBOX_PROVIDERS,
  type MailboxAccountStatus,
  type MailboxColorTagId,
  type MailboxProviderType,
} from '@/constants/mailboxes';

export interface MailboxAccountDocument {
  _id: mongoose.Types.ObjectId;
  provider: MailboxProviderType;
  email: string;
  displayName: string;
  avatarUrl: string;
  colorTag: MailboxColorTagId;
  status: MailboxAccountStatus;
  statusReason?: string | null;
  scopes: string[];
  permanentDeleteGranted: boolean;
  connectedAccountId?: string | null;
  encryptedRefreshToken?: string;
  messagesTotal: number;
  threadsTotal: number;
  lastSyncAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const colorIds = MAILBOX_COLOR_TAGS.map((c) => c.id);

const mailboxAccountSchema = new Schema<MailboxAccountDocument>(
  {
    provider: {
      type: String,
      enum: MAILBOX_PROVIDERS,
      default: 'gmail',
      required: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    displayName: { type: String, trim: true, default: '' },
    avatarUrl: { type: String, trim: true, default: '' },
    colorTag: {
      type: String,
      enum: colorIds,
      default: 'teal',
    },
    status: {
      type: String,
      enum: MAILBOX_ACCOUNT_STATUSES,
      default: 'connected',
      index: true,
    },
    statusReason: { type: String, default: null },
    scopes: { type: [String], default: [] },
    permanentDeleteGranted: { type: Boolean, default: false },
    connectedAccountId: { type: String, default: null, index: true },
    encryptedRefreshToken: { type: String, default: '' },
    messagesTotal: { type: Number, default: 0, min: 0 },
    threadsTotal: { type: Number, default: 0, min: 0 },
    lastSyncAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const MailboxAccountModel: Model<MailboxAccountDocument> =
  (mongoose.models.MailboxAccount as Model<MailboxAccountDocument>) ||
  mongoose.model<MailboxAccountDocument>('MailboxAccount', mailboxAccountSchema);
