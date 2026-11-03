import mongoose, { Schema, type Model } from 'mongoose';
import { CRON_JOB_STATUSES, type CronJobStatus } from '@/constants/dashboard';
import type { CronTaskResult } from '@/types/connections';
import type { CronMailboxResult } from '@/types/dashboard';

export interface CronRunDocument {
  _id: mongoose.Types.ObjectId;
  jobName: string;
  status: CronJobStatus;
  ranAt: Date;
  durationMs: number;
  summary?: string;
  mailboxes: CronMailboxResult[];
  tasks: CronTaskResult[];
  totalDeleted: number;
  errorCount: number;
  lastError?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const cronMailboxSubSchema = new Schema<CronMailboxResult>(
  {
    mailbox: { type: String, required: true, trim: true, maxlength: 160 },
    provider: { type: String, required: true, trim: true, maxlength: 60 },
    deletedCount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: CRON_JOB_STATUSES, default: 'success' },
    error: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false },
);

const cronTaskSubSchema = new Schema<CronTaskResult>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: CRON_JOB_STATUSES, default: 'success' },
    durationMs: { type: Number, default: 0, min: 0 },
    summary: { type: String, default: '', trim: true, maxlength: 400 },
    errors: { type: [String], default: [] },
  },
  { _id: false, suppressReservedKeysWarning: true },
);

const cronRunSchema = new Schema<CronRunDocument>(
  {
    jobName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      index: true,
    },
    status: {
      type: String,
      enum: CRON_JOB_STATUSES,
      default: 'success',
      index: true,
    },
    ranAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    durationMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    summary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    mailboxes: {
      type: [cronMailboxSubSchema],
      default: [],
    },
    tasks: {
      type: [cronTaskSubSchema],
      default: [],
    },
    totalDeleted: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastError: {
      type: String,
      default: null,
      maxlength: 400,
    },
  },
  {
    collection: 'cron_runs',
    timestamps: true,
    versionKey: false,
  },
);

cronRunSchema.index({ jobName: 1, ranAt: -1 });
cronRunSchema.index({ ranAt: -1 });

export const CronRunModel: Model<CronRunDocument> =
  (mongoose.models.CronRun as Model<CronRunDocument>) ||
  mongoose.model<CronRunDocument>('CronRun', cronRunSchema);
