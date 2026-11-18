import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CELEBRATION_CALENDAR_SYSTEMS,
  CELEBRATION_CATEGORIES,
  CELEBRATION_DEFAULT_AUTHORITY,
  CELEBRATION_KINDS,
  CELEBRATION_POST_ON_OPTIONS,
  CELEBRATION_RULE_TYPES,
  type CelebrationCalendarSystem,
  type CelebrationCategory,
  type CelebrationKind,
  type CelebrationPostOn,
  type CelebrationRuleType,
} from '@/constants/celebrations';

export interface CelebrationDayDocument extends Document {
  key: string;
  title: string;
  category: CelebrationCategory;
  kind: CelebrationKind;
  fixed?: {
    month: number;
    day: number;
  } | null;
  rule?: {
    type: CelebrationRuleType;
    month?: number;
    weekday?: number;
    n?: number;
    dayOfYear?: number;
    baseKey?: string;
    offsetDays?: number;
  } | null;
  variableInfo?: {
    calendarSystem: CelebrationCalendarSystem;
    authority: string;
    searchHints: string[];
    regionNotes: string;
  } | null;
  observances: Array<{
    label: string;
    offsetDays: number;
  }>;
  summary: string;
  postPolicy: {
    postOn: CelebrationPostOn;
    leadDays: number;
    tone: string;
    avoidTopics: string[];
  };
  imageHints: {
    motifs: string[];
    mood: string;
    avoid: string[];
  };
  regions: string[];
  active: boolean;
  isBuiltIn: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CelebrationDaySchema = new Schema<CelebrationDayDocument>(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: CELEBRATION_CATEGORIES, default: 'custom', index: true },
    kind: { type: String, enum: CELEBRATION_KINDS, required: true, index: true },
    fixed: {
      type: new Schema(
        {
          month: { type: Number, required: true, min: 1, max: 12 },
          day: { type: Number, required: true, min: 1, max: 31 },
        },
        { _id: false },
      ),
      default: null,
    },
    rule: {
      type: new Schema(
        {
          type: { type: String, enum: CELEBRATION_RULE_TYPES, required: true },
          month: { type: Number, min: 1, max: 12 },
          weekday: { type: Number, min: 0, max: 6 },
          n: { type: Number, min: -1, max: 5 },
          dayOfYear: { type: Number, min: 1, max: 366 },
          baseKey: { type: String, trim: true },
          offsetDays: { type: Number, min: -365, max: 365 },
        },
        { _id: false },
      ),
      default: null,
    },
    variableInfo: {
      type: new Schema(
        {
          calendarSystem: {
            type: String,
            enum: CELEBRATION_CALENDAR_SYSTEMS,
            default: 'hindu-lunar',
          },
          authority: { type: String, default: CELEBRATION_DEFAULT_AUTHORITY, trim: true },
          searchHints: { type: [String], default: [] },
          regionNotes: { type: String, default: '', trim: true },
        },
        { _id: false },
      ),
      default: null,
    },
    observances: {
      type: [
        new Schema(
          {
            label: { type: String, required: true, trim: true },
            offsetDays: { type: Number, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    summary: { type: String, required: true, trim: true },
    postPolicy: {
      type: new Schema(
        {
          postOn: { type: String, enum: CELEBRATION_POST_ON_OPTIONS, default: 'day' },
          leadDays: { type: Number, default: 3, min: 0, max: 30 },
          tone: { type: String, default: 'Warm, authentic, concise', trim: true },
          avoidTopics: { type: [String], default: [] },
        },
        { _id: false },
      ),
      default: () => ({
        postOn: 'day',
        leadDays: 3,
        tone: 'Warm, authentic, concise',
        avoidTopics: [],
      }),
    },
    imageHints: {
      type: new Schema(
        {
          motifs: { type: [String], default: [] },
          mood: { type: String, default: 'refined, modern, minimal', trim: true },
          avoid: { type: [String], default: [] },
        },
        { _id: false },
      ),
      default: () => ({
        motifs: [],
        mood: 'refined, modern, minimal',
        avoid: [],
      }),
    },
    regions: { type: [String], default: ['IN'] },
    active: { type: Boolean, default: true, index: true },
    isBuiltIn: { type: Boolean, default: false },
  },
  { timestamps: true },
);

CelebrationDaySchema.index({ active: 1, kind: 1 });

export const CelebrationDayModel: Model<CelebrationDayDocument> =
  (mongoose.models.CelebrationDay as Model<CelebrationDayDocument>) ||
  mongoose.model<CelebrationDayDocument>('CelebrationDay', CelebrationDaySchema);
