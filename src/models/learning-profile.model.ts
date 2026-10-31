import mongoose, { Schema, type Model } from 'mongoose';
import {
  DEFAULT_DAILY_TOPIC_MIX,
  LEARNING_DOMAINS,
  type LearningDomain,
} from '@/constants/learning';

export interface LearningDomainSubdoc {
  domain: LearningDomain;
  selfRating: number;
  aiEstimatedDepth: number;
  notes: string;
}

export interface LearningProfileDocument {
  _id: mongoose.Types.ObjectId;
  singletonKey: string;
  domains: LearningDomainSubdoc[];
  strengths: string[];
  weakAreas: string[];
  emergingTech: string[];
  architectureGaps: string[];
  dailyMix: {
    currentStack: number;
    systemDesign: number;
    emergingTech: number;
    targetCompany: number;
  };
  weeklyGoal: number;
  weeklyDigestEnabled: boolean;
  digestEmail: string;
  lastAnalyzedAt: Date | null;
  lastDigestSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const learningDomainSubSchema = new Schema<LearningDomainSubdoc>(
  {
    domain: { type: String, enum: LEARNING_DOMAINS, required: true },
    selfRating: { type: Number, min: 0, max: 100, default: 70 },
    aiEstimatedDepth: { type: Number, min: 0, max: 100, default: 70 },
    notes: { type: String, default: '', trim: true, maxlength: 260 },
  },
  { _id: false },
);

const learningProfileSchema = new Schema<LearningProfileDocument>(
  {
    singletonKey: { type: String, required: true, unique: true, default: 'primary' },
    domains: { type: [learningDomainSubSchema], default: [] },
    strengths: { type: [String], default: [] },
    weakAreas: { type: [String], default: [] },
    emergingTech: { type: [String], default: [] },
    architectureGaps: { type: [String], default: [] },
    dailyMix: {
      currentStack: { type: Number, default: DEFAULT_DAILY_TOPIC_MIX.currentStack, min: 0, max: 5 },
      systemDesign: { type: Number, default: DEFAULT_DAILY_TOPIC_MIX.systemDesign, min: 0, max: 5 },
      emergingTech: { type: Number, default: DEFAULT_DAILY_TOPIC_MIX.emergingTech, min: 0, max: 5 },
      targetCompany: { type: Number, default: DEFAULT_DAILY_TOPIC_MIX.targetCompany, min: 0, max: 5 },
    },
    weeklyGoal: { type: Number, default: 10, min: 1, max: 35 },
    weeklyDigestEnabled: { type: Boolean, default: false },
    digestEmail: { type: String, default: '', trim: true, maxlength: 180 },
    lastAnalyzedAt: { type: Date, default: null },
    lastDigestSentAt: { type: Date, default: null },
  },
  {
    collection: 'learning_profiles',
    timestamps: true,
    versionKey: false,
  },
);

export const LearningProfileModel: Model<LearningProfileDocument> =
  (mongoose.models.LearningProfile as Model<LearningProfileDocument>) ||
  mongoose.model<LearningProfileDocument>('LearningProfile', learningProfileSchema);
