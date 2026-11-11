import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  TARGET_COMPANY_STATUSES,
  TARGET_PRIORITIES,
  type TargetCompanyStatus,
  type TargetPriority,
} from '@/constants/linkedin';

export interface TargetContactSubdoc {
  id: string;
  name: string;
  role: string;
  linkedinUrl: string;
  note: string;
}

export interface TargetDocument extends Document {
  _id: mongoose.Types.ObjectId;
  company: string;
  website: string;
  linkedinUrl: string;
  careersUrl: string;
  rolesOfInterest: string[];
  techStack: string[];
  priority: TargetPriority;
  status: TargetCompanyStatus;
  notes: string;
  contacts: TargetContactSubdoc[];
  rssFeeds: string[];
  lastNewsFetchedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const targetContactSubSchema = new Schema<TargetContactSubdoc>(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    role: { type: String, default: '', trim: true, maxlength: 120 },
    linkedinUrl: { type: String, default: '', trim: true, maxlength: 1000 },
    note: { type: String, default: '', trim: true, maxlength: 600 },
  },
  { _id: false },
);

const targetSchema = new Schema<TargetDocument>(
  {
    company: { type: String, required: true, trim: true, maxlength: 120, index: true },
    website: { type: String, default: '', trim: true, maxlength: 1000 },
    linkedinUrl: { type: String, default: '', trim: true, maxlength: 1000 },
    careersUrl: { type: String, default: '', trim: true, maxlength: 1000 },
    rolesOfInterest: { type: [String], default: [] },
    techStack: { type: [String], default: [] },
    priority: {
      type: String,
      enum: TARGET_PRIORITIES,
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: TARGET_COMPANY_STATUSES,
      default: 'watching',
      index: true,
    },
    notes: { type: String, default: '', maxlength: 4000 },
    contacts: { type: [targetContactSubSchema], default: [] },
    rssFeeds: { type: [String], default: [] },
    lastNewsFetchedAt: { type: Date, default: null },
  },
  {
    collection: 'targets',
    timestamps: true,
  },
);

targetSchema.index({ status: 1, priority: 1, updatedAt: -1 });

export const TargetModel: Model<TargetDocument> =
  (mongoose.models.Target as Model<TargetDocument>) ||
  mongoose.model<TargetDocument>('Target', targetSchema);
