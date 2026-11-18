import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CELEBRATION_OCCURRENCE_STATUSES,
  CELEBRATION_VERIFIED_BY,
  type CelebrationOccurrenceStatus,
  type CelebrationVerifiedBy,
} from '@/constants/celebrations';

export interface CelebrationOccurrenceDocument extends Document {
  celebrationKey: string;
  year: number;
  date: string; // YYYY-MM-DD
  observanceDates: Array<{
    label: string;
    date: string;
  }>;
  status: CelebrationOccurrenceStatus;
  confidence: number;
  sources: Array<{
    url: string;
    domain: string;
    titleSnippet: string;
    dateFound: string;
    checkedAt: Date;
  }>;
  verifiedAt: Date | null;
  verifiedBy: CelebrationVerifiedBy;
  previousDate: string | null;
  changeLog: Array<{
    at: Date;
    from: string | null;
    to: string;
    reason: string;
    by: CelebrationVerifiedBy;
  }>;
  lockedByAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CelebrationOccurrenceSchema = new Schema<CelebrationOccurrenceDocument>(
  {
    celebrationKey: { type: String, required: true, trim: true, lowercase: true, index: true },
    year: { type: Number, required: true, min: 2020, max: 2100, index: true },
    date: { type: String, required: true, trim: true, index: true },
    observanceDates: {
      type: [
        new Schema(
          {
            label: { type: String, required: true, trim: true },
            date: { type: String, required: true, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    status: {
      type: String,
      enum: CELEBRATION_OCCURRENCE_STATUSES,
      default: 'unverified',
      index: true,
    },
    confidence: { type: Number, default: 0, min: 0, max: 1 },
    sources: {
      type: [
        new Schema(
          {
            url: { type: String, required: true, trim: true },
            domain: { type: String, required: true, trim: true },
            titleSnippet: { type: String, default: '', trim: true },
            dateFound: { type: String, required: true, trim: true },
            checkedAt: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: String, enum: CELEBRATION_VERIFIED_BY, default: 'rules' },
    previousDate: { type: String, default: null },
    changeLog: {
      type: [
        new Schema(
          {
            at: { type: Date, required: true },
            from: { type: String, default: null },
            to: { type: String, required: true },
            reason: { type: String, required: true, trim: true },
            by: { type: String, enum: CELEBRATION_VERIFIED_BY, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    lockedByAdmin: { type: Boolean, default: false },
  },
  { timestamps: true },
);

CelebrationOccurrenceSchema.index({ celebrationKey: 1, year: 1 }, { unique: true });
CelebrationOccurrenceSchema.index({ year: 1, status: 1, date: 1 });

export const CelebrationOccurrenceModel: Model<CelebrationOccurrenceDocument> =
  (mongoose.models.CelebrationOccurrence as Model<CelebrationOccurrenceDocument>) ||
  mongoose.model<CelebrationOccurrenceDocument>(
    'CelebrationOccurrence',
    CelebrationOccurrenceSchema,
  );
