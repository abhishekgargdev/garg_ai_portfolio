import mongoose, { Schema, type Model } from 'mongoose';
import {
  CLEANUP_ACTIONS,
  MAILBOX_CATEGORIES,
  MAILBOX_HARD_CAP_MAX,
  type CleanupAction,
} from '@/constants/mailboxes';
import type { CleanupRuleConditions } from '@/types/mailboxes';

export interface CleanupRuleDocument {
  _id: mongoose.Types.ObjectId;
  name: string;
  accountIds: string[];
  allAccounts: boolean;
  enabled: boolean;
  conditions: CleanupRuleConditions;
  action: CleanupAction;
  maxPerRun: number;
  dryRun: boolean;
  firstRunCompleted: boolean;
  lastRunAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const conditionsSubSchema = new Schema<CleanupRuleConditions>(
  {
    fromContains: { type: [String], default: [] },
    fromDomains: { type: [String], default: [] },
    subjectContains: { type: [String], default: [] },
    categories: {
      type: [String],
      enum: MAILBOX_CATEGORIES,
      default: [],
    },
    hasLabel: { type: [String], default: [] },
    olderThanDays: { type: Number, default: 30, min: 0, max: 3650 },
    unreadOnly: { type: Boolean, default: false },
    excludeStarred: { type: Boolean, default: true },
    excludeImportant: { type: Boolean, default: true },
    excludeSenders: { type: [String], default: [] },
  },
  { _id: false },
);

const cleanupRuleSchema = new Schema<CleanupRuleDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    accountIds: { type: [String], default: [] },
    allAccounts: { type: Boolean, default: true },
    enabled: { type: Boolean, default: true, index: true },
    conditions: { type: conditionsSubSchema, required: true },
    action: {
      type: String,
      enum: CLEANUP_ACTIONS,
      default: 'trash',
      required: true,
    },
    maxPerRun: { type: Number, default: 50, min: 1, max: MAILBOX_HARD_CAP_MAX },
    dryRun: { type: Boolean, default: true },
    firstRunCompleted: { type: Boolean, default: false },
    lastRunAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

cleanupRuleSchema.index({ enabled: 1, updatedAt: -1 });

export const CleanupRuleModel: Model<CleanupRuleDocument> =
  (mongoose.models.CleanupRule as Model<CleanupRuleDocument>) ||
  mongoose.model<CleanupRuleDocument>('CleanupRule', cleanupRuleSchema);
