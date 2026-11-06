import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  CONTENT_IDEA_SOURCE_TYPES,
  type ContentIdeaSourceType,
} from '@/constants/linkedin';
import { NEWS_CATEGORIES, type NewsCategory } from '@/constants/news';

export interface ContentIdeaDocument extends Document {
  _id: mongoose.Types.ObjectId;
  urlHash: string;
  sourceType: ContentIdeaSourceType;
  sourceLabel: string;
  sourceName: string;
  sourceUrl: string;
  finalUrl: string;
  domain: string;
  title: string;
  url: string;
  summary: string;
  publishedAt: Date | null;
  category: NewsCategory;
  whyItMatters: string;
  postAngle: string;
  score: number;
  verified: boolean;
  provider: string;
  fetchedAt: Date;
  used: boolean;
  saved: boolean;
  dismissed: boolean;
  companyId?: string | null;
  companyName?: string | null;
  groundingQueries?: string[];
  createdAt: Date;
  updatedAt: Date;
}

const contentIdeaSchema = new Schema<ContentIdeaDocument>(
  {
    urlHash: { type: String, required: true, unique: true, index: true },
    sourceType: {
      type: String,
      enum: CONTENT_IDEA_SOURCE_TYPES,
      required: true,
      index: true,
    },
    sourceLabel: { type: String, default: '', trim: true, maxlength: 120 },
    sourceName: { type: String, default: '', trim: true, maxlength: 120 },
    sourceUrl: { type: String, default: '', trim: true, maxlength: 1200 },
    finalUrl: { type: String, default: '', trim: true, maxlength: 1200 },
    domain: { type: String, default: '', trim: true, lowercase: true, maxlength: 160, index: true },
    title: { type: String, required: true, trim: true, maxlength: 260 },
    url: { type: String, required: true, trim: true, maxlength: 1200 },
    summary: { type: String, default: '', trim: true, maxlength: 2000 },
    publishedAt: { type: Date, default: null, index: true },
    category: {
      type: String,
      enum: NEWS_CATEGORIES,
      default: 'tech-ai',
      index: true,
    },
    whyItMatters: { type: String, default: '', trim: true, maxlength: 400 },
    postAngle: { type: String, default: '', trim: true, maxlength: 400 },
    score: { type: Number, default: 70, min: 0, max: 100, index: true },
    verified: { type: Boolean, default: false, index: true },
    provider: { type: String, default: 'rss', trim: true, maxlength: 80 },
    fetchedAt: { type: Date, default: Date.now, index: true },
    used: { type: Boolean, default: false, index: true },
    saved: { type: Boolean, default: false, index: true },
    dismissed: { type: Boolean, default: false, index: true },
    companyId: { type: String, default: null, index: true },
    companyName: { type: String, default: null, trim: true, maxlength: 120 },
    groundingQueries: { type: [String], default: [] },
  },
  {
    collection: 'content_ideas',
    timestamps: true,
  },
);

contentIdeaSchema.index({ sourceType: 1, score: -1, publishedAt: -1 });
contentIdeaSchema.index({ category: 1, dismissed: 1, score: -1, fetchedAt: -1 });

export const ContentIdeaModel: Model<ContentIdeaDocument> =
  (mongoose.models.ContentIdea as Model<ContentIdeaDocument>) ||
  mongoose.model<ContentIdeaDocument>('ContentIdea', contentIdeaSchema);
