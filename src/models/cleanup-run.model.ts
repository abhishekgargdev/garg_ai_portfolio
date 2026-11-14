import mongoose, { Schema, type Model } from 'mongoose';
import { CLEANUP_ACTIONS, type CleanupAction } from '@/constants/mailboxes';

export interface CleanupRunDocument {
  _id: mongoose.Types.ObjectId;
  accountId: string;
  accountEmail: string;
  ruleId: string;
  ruleName: string;
  action: CleanupAction;
  matched: number;
  trashed: number;
  deleted: number;
  errors: string[];
  dryRun: boolean;
  forcedFirstRunDryRun: boolean;
  trashedMessageIds: string[];
  undoAvailableUntil?: Date | null;
  undoneAt?: Date | null;
  startedAt: Date;
  durationMs: number;
  createdAt: Date;
}

const cleanupRunSchema = new Schema<CleanupRunDocument>(
  {
    accountId: { type: String, required: true, index: true },
    accountEmail: { type: String, required: true, trim: true },
    ruleId: { type: String, required: true, index: true },
    ruleName: { type: String, required: true, trim: true },
    action: { type: String, enum: CLEANUP_ACTIONS, default: 'trash' },
    matched: { type: Number, default: 0, min: 0 },
    trashed: { type: Number, default: 0, min: 0 },
    deleted: { type: Number, default: 0, min: 0 },
    errors: { type: [String], default: [] },
    dryRun: { type: Boolean, default: true, index: true },
    forcedFirstRunDryRun: { type: Boolean, default: false },
    trashedMessageIds: { type: [String], default: [] },
    undoAvailableUntil: { type: Date, default: null },
    undoneAt: { type: Date, default: null },
    startedAt: { type: Date, default: () => new Date(), index: true },
    durationMs: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    suppressReservedKeysWarning: true,
  },
);

cleanupRunSchema.index({ startedAt: -1 });
cleanupRunSchema.index({ accountId: 1, startedAt: -1 });

export const CleanupRunModel: Model<CleanupRunDocument> =
  (mongoose.models.CleanupRun as Model<CleanupRunDocument>) ||
  mongoose.model<CleanupRunDocument>('CleanupRun', cleanupRunSchema);
