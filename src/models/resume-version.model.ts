import mongoose, { Schema, type Model } from 'mongoose';
import {
  RESUME_COUNTRIES,
  RESUME_MODES,
  RESUME_TEMPLATES,
  type ResumeCountryCode,
  type ResumeMode,
  type ResumeTemplateKey,
} from '@/constants/resume';
import type {
  AtsCheckReport,
  JdAnalysisResult,
  ResumeSelectedContent,
  ResumeStyleConfig,
} from '@/types/resume';

export interface ResumeVersionDocument {
  _id: mongoose.Types.ObjectId;
  title: string;
  targetRole: string;
  company: string;
  country: ResumeCountryCode;
  mode: ResumeMode;
  jdText: string;
  jdUrl: string;
  jdAnalysis: JdAnalysisResult | null;
  selectedContent: ResumeSelectedContent;
  style: ResumeStyleConfig;
  templateKey: ResumeTemplateKey;
  pdfUrl: string;
  pdfPublicId: string;
  filename: string;
  matchScore: number;
  atsReport: AtsCheckReport | null;
  coverLetter: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const resumeVersionSchema = new Schema<ResumeVersionDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    targetRole: { type: String, required: true, trim: true, maxlength: 140 },
    company: { type: String, default: '', trim: true, maxlength: 120 },
    country: { type: String, enum: RESUME_COUNTRIES, default: 'india', index: true },
    mode: { type: String, enum: RESUME_MODES, default: 'general' },
    jdText: { type: String, default: '' },
    jdUrl: { type: String, default: '', trim: true },
    jdAnalysis: { type: Schema.Types.Mixed, default: null },
    selectedContent: { type: Schema.Types.Mixed, required: true },
    style: { type: Schema.Types.Mixed, required: true },
    templateKey: { type: String, enum: RESUME_TEMPLATES, default: 'classic' },
    pdfUrl: { type: String, default: '', trim: true },
    pdfPublicId: { type: String, default: '', trim: true },
    filename: { type: String, default: '', trim: true },
    matchScore: { type: Number, default: 0, min: 0, max: 100 },
    atsReport: { type: Schema.Types.Mixed, default: null },
    coverLetter: { type: String, default: '' },
    isDefault: { type: Boolean, default: false, index: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

resumeVersionSchema.index({ createdAt: -1 });
resumeVersionSchema.index({ targetRole: 'text', company: 'text', title: 'text' });

export const ResumeVersionModel: Model<ResumeVersionDocument> =
  (mongoose.models.ResumeVersion as Model<ResumeVersionDocument>) ||
  mongoose.model<ResumeVersionDocument>('ResumeVersion', resumeVersionSchema);
