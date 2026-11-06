import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CONTENT_PLAN_RECURRENCE_KINDS,
  CONTENT_PLAN_SOURCE_POLICIES,
  LINKEDIN_CANONICAL_POST_TYPES,
  LINKEDIN_POST_LANGUAGES,
  LINKEDIN_POST_TONES,
  type ContentPlanRecurrenceKind,
  type ContentPlanSourcePolicy,
  type LinkedinCanonicalPostType,
  type LinkedinPostLanguage,
  type LinkedinPostTone,
} from '@/constants/linkedin';

export interface ContentPlanRecurrence {
  kind: ContentPlanRecurrenceKind;
  weekdays: number[]; // 0 (Sun) - 6 (Sat)
  dayOfMonth: number | null; // 1 - 31
  dates: string[]; // YYYY-MM-DD explicit dates
}

export interface ContentPlanRuleDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  enabled: boolean;
  type: LinkedinCanonicalPostType;
  recurrence: ContentPlanRecurrence;
  category: string;
  topicHints: string[];
  tone: LinkedinPostTone;
  language: LinkedinPostLanguage;
  autopilot: boolean;
  maxPerWeek: number;
  leadDays: number;
  sourcePolicy: ContentPlanSourcePolicy;
  createdAt: Date;
  updatedAt: Date;
}

const recurrenceSchema = new Schema<ContentPlanRecurrence>(
  {
    kind: { type: String, enum: CONTENT_PLAN_RECURRENCE_KINDS, default: 'weekly' },
    weekdays: { type: [Number], default: [] },
    dayOfMonth: { type: Number, default: null, min: 1, max: 31 },
    dates: { type: [String], default: [] },
  },
  { _id: false },
);

const contentPlanRuleSchema = new Schema<ContentPlanRuleDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    enabled: { type: Boolean, default: true, index: true },
    type: { type: String, enum: LINKEDIN_CANONICAL_POST_TYPES, default: 'news' },
    recurrence: {
      type: recurrenceSchema,
      default: () => ({ kind: 'weekly', weekdays: [1, 4], dayOfMonth: null, dates: [] }),
    },
    category: { type: String, default: 'tech-ai', trim: true, maxlength: 80 },
    topicHints: { type: [String], default: [] },
    tone: { type: String, enum: LINKEDIN_POST_TONES, default: 'professional' },
    language: { type: String, enum: LINKEDIN_POST_LANGUAGES, default: 'English' },
    autopilot: { type: Boolean, default: false },
    maxPerWeek: { type: Number, default: 2, min: 1, max: 7 },
    leadDays: { type: Number, default: 3, min: 0, max: 30 },
    sourcePolicy: {
      type: String,
      enum: CONTENT_PLAN_SOURCE_POLICIES,
      default: 'verified-news-only',
    },
  },
  {
    collection: 'linkedin_content_plan_rules',
    timestamps: true,
  },
);

contentPlanRuleSchema.index({ enabled: 1, createdAt: -1 });

export const ContentPlanRuleModel: Model<ContentPlanRuleDocument> =
  (mongoose.models.ContentPlanRule as Model<ContentPlanRuleDocument>) ||
  mongoose.model<ContentPlanRuleDocument>('ContentPlanRule', contentPlanRuleSchema);
