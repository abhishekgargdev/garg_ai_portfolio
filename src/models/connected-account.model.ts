import mongoose, { Schema, type Model } from 'mongoose';
import {
  CONNECTED_ACCOUNT_PROVIDERS,
  CONNECTED_ACCOUNT_STATUSES,
  type ConnectedAccountProvider,
  type ConnectedAccountStatus,
} from '@/constants/connections';

export interface ConnectedAccountDocument {
  _id: mongoose.Types.ObjectId;
  provider: ConnectedAccountProvider;
  externalId: string;
  email: string;
  name: string;
  avatar: string;
  scopes: string[];
  accessTokenEnc: string;
  refreshTokenEnc: string | null;
  accessTokenExpiresAt: Date | null;
  refreshTokenExpiresAt: Date | null;
  status: ConnectedAccountStatus;
  lastRefreshAt: Date | null;
  lastUsedAt: Date | null;
  lastHealthCheckAt: Date | null;
  lastError: string | null;
  refreshFailureCount: number;
  tokenVersion: number;
  alertByEmail: boolean;
  lastReminderLevelSent: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const connectedAccountSchema = new Schema<ConnectedAccountDocument>(
  {
    provider: {
      type: String,
      enum: CONNECTED_ACCOUNT_PROVIDERS,
      required: true,
      index: true,
    },
    externalId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    email: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 180,
      index: true,
    },
    name: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
    avatar: {
      type: String,
      default: '',
      trim: true,
      maxlength: 600,
    },
    scopes: {
      type: [String],
      default: [],
    },
    accessTokenEnc: {
      type: String,
      required: true,
    },
    refreshTokenEnc: {
      type: String,
      default: null,
    },
    accessTokenExpiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    refreshTokenExpiresAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: CONNECTED_ACCOUNT_STATUSES,
      default: 'active',
      index: true,
    },
    lastRefreshAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    lastHealthCheckAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
      maxlength: 400,
    },
    refreshFailureCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    tokenVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    alertByEmail: {
      type: Boolean,
      default: true,
    },
    lastReminderLevelSent: {
      type: Number,
      default: null,
    },
  },
  {
    collection: 'connected_accounts',
    timestamps: true,
    versionKey: false,
  },
);

connectedAccountSchema.index({ provider: 1, externalId: 1 }, { unique: true });
connectedAccountSchema.index({ provider: 1, email: 1 });
connectedAccountSchema.index({ status: 1, accessTokenExpiresAt: 1 });

export const ConnectedAccountModel: Model<ConnectedAccountDocument> =
  (mongoose.models.ConnectedAccount as Model<ConnectedAccountDocument>) ||
  mongoose.model<ConnectedAccountDocument>('ConnectedAccount', connectedAccountSchema);
