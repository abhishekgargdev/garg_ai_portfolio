import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  LINKEDIN_CANONICAL_POST_TYPES,
  LINKEDIN_SCHEDULER_DEFAULTS,
  type LinkedinCanonicalPostType,
} from '@/constants/linkedin';
import {
  MISSING_IMAGE_POLICIES,
  type MissingImagePolicy,
} from '@/constants/linkedin-images';

export interface SchedulerSettingsDocument extends Document {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'linkedin-scheduler';
  timezone: string;
  approvalRequiredDefault: boolean;
  autopilotTypes: LinkedinCanonicalPostType[];
  globalKillSwitch: boolean;
  maxPostsPerDay: number;
  maxPostsPerWeek: number;
  minHoursBetweenPosts: number;
  quietDates: string[]; // YYYY-MM-DD
  graceDays: number;
  generationWindowDays: number;
  requireVerifiedSources: boolean;
  blockedWords: string[];
  retryLimit: number;
  missingImagePolicy: MissingImagePolicy;
  missingImageWaitDays: number;
  updatedAt: Date;
}

const schedulerSettingsSchema = new Schema<SchedulerSettingsDocument>(
  {
    singletonKey: {
      type: String,
      enum: ['linkedin-scheduler'],
      default: 'linkedin-scheduler',
      unique: true,
    },
    timezone: { type: String, default: LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE, maxlength: 64 },
    approvalRequiredDefault: {
      type: Boolean,
      default: LINKEDIN_SCHEDULER_DEFAULTS.APPROVAL_REQUIRED_DEFAULT,
    },
    autopilotTypes: {
      type: [{ type: String, enum: LINKEDIN_CANONICAL_POST_TYPES }],
      default: [],
    },
    globalKillSwitch: { type: Boolean, default: false },
    maxPostsPerDay: {
      type: Number,
      default: LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_DAY,
      min: 1,
      max: 5,
    },
    maxPostsPerWeek: {
      type: Number,
      default: LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_WEEK,
      min: 1,
      max: 21,
    },
    minHoursBetweenPosts: {
      type: Number,
      default: LINKEDIN_SCHEDULER_DEFAULTS.MIN_HOURS_BETWEEN_POSTS,
      min: 0,
      max: 168,
    },
    quietDates: { type: [String], default: [] },
    graceDays: {
      type: Number,
      default: LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS,
      min: 0,
      max: 30,
    },
    generationWindowDays: {
      type: Number,
      default: LINKEDIN_SCHEDULER_DEFAULTS.GENERATION_WINDOW_DAYS,
      min: 1,
      max: 30,
    },
    requireVerifiedSources: {
      type: Boolean,
      default: LINKEDIN_SCHEDULER_DEFAULTS.REQUIRE_VERIFIED_SOURCES,
    },
    blockedWords: {
      type: [String],
      default: () => [...LINKEDIN_SCHEDULER_DEFAULTS.BLOCKED_WORDS],
    },
    retryLimit: {
      type: Number,
      default: LINKEDIN_SCHEDULER_DEFAULTS.RETRY_LIMIT,
      min: 1,
      max: 10,
    },
    missingImagePolicy: {
      type: String,
      enum: MISSING_IMAGE_POLICIES,
      default: 'block-and-alert',
    },
    missingImageWaitDays: {
      type: Number,
      default: 2,
      min: 1,
      max: 14,
    },
  },
  {
    collection: 'linkedin_scheduler_settings',
    timestamps: true,
  },
);

export const SchedulerSettingsModel: Model<SchedulerSettingsDocument> =
  (mongoose.models.SchedulerSettings as Model<SchedulerSettingsDocument>) ||
  mongoose.model<SchedulerSettingsDocument>('SchedulerSettings', schedulerSettingsSchema);
