import mongoose, { Schema, type Model } from 'mongoose';
import type { DeviceType } from '@/lib/validators/tracking';

/**
 * Privacy-first page-view record. Intentionally stores zero PII
 * (no IP addresses, no cookies, no user agents, no query strings).
 */
export interface PageViewDocument {
  _id: mongoose.Types.ObjectId;
  path: string;
  referrerHost: string | null;
  deviceType: DeviceType;
  createdAt: Date;
}

const pageViewSchema = new Schema<PageViewDocument>(
  {
    path: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    referrerHost: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    deviceType: {
      type: String,
      enum: ['mobile', 'tablet', 'desktop'],
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  },
);

const PAGE_VIEW_RETENTION_SECONDS = 60 * 60 * 24 * 180; // 180 days

pageViewSchema.index({ createdAt: 1 }, { expireAfterSeconds: PAGE_VIEW_RETENTION_SECONDS });
pageViewSchema.index({ path: 1, createdAt: -1 });

export const PageViewModel: Model<PageViewDocument> =
  (mongoose.models.PageView as Model<PageViewDocument>) ||
  mongoose.model<PageViewDocument>('PageView', pageViewSchema);
