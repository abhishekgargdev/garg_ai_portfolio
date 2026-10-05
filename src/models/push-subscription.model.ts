import mongoose, { Schema, type Model } from 'mongoose';
import {
  DEFAULT_PUSH_PREFERENCES,
  DEFAULT_PUSH_QUIET_HOURS,
  type PushEventType,
} from '@/constants/push';
import type { PushQuietHours } from '@/types/push';

export interface PushSubscriptionDocument {
  _id: mongoose.Types.ObjectId;
  endpoint: string;
  keysEnc: string;
  deviceLabel: string;
  userAgent: string;
  enabled: boolean;
  preferences: Record<PushEventType, boolean>;
  quietHours: PushQuietHours;
  failureCount: number;
  lastSuccessAt: Date | null;
  lastFailureAt: Date | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const pushSubscriptionSchema = new Schema<PushSubscriptionDocument>(
  {
    endpoint: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    keysEnc: {
      type: String,
      required: true,
    },
    deviceLabel: {
      type: String,
      default: 'Admin Browser',
      trim: true,
      maxlength: 120,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 300,
    },
    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    preferences: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_PUSH_PREFERENCES }),
    },
    quietHours: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_PUSH_QUIET_HOURS }),
    },
    failureCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSuccessAt: {
      type: Date,
      default: null,
    },
    lastFailureAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const PushSubscriptionModel: Model<PushSubscriptionDocument> =
  (mongoose.models.PushSubscription as Model<PushSubscriptionDocument>) ||
  mongoose.model<PushSubscriptionDocument>('PushSubscription', pushSubscriptionSchema);
