import mongoose, { Schema, type Model } from 'mongoose';
import { TRACK_EVENT_TYPES, type TrackEventType } from '@/constants/system';
import type { DeviceType } from '@/lib/validators/tracking';

/**
 * Privacy-first analytics tracking document stored in the `tracks` collection.
 * Never stores raw IP addresses, emails, cookies, or personal identifiers — only a truncated SHA-256 IP hash.
 */
export interface TrackDocument {
  _id: mongoose.Types.ObjectId;
  eventType: TrackEventType;
  path: string;
  referrerHost: string | null;
  country: string;
  deviceType: DeviceType;
  ipHash: string;
  meta: Record<string, string | number | boolean>;
  createdAt: Date;
}

const trackSchema = new Schema<TrackDocument>(
  {
    eventType: {
      type: String,
      enum: TRACK_EVENT_TYPES,
      default: 'page_view',
      required: true,
      index: true,
    },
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
    country: {
      type: String,
      default: 'Unknown',
      trim: true,
      maxlength: 64,
    },
    deviceType: {
      type: String,
      enum: ['mobile', 'tablet', 'desktop'],
      required: true,
    },
    ipHash: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    meta: {
      type: Schema.Types.Mixed,
      default: () => ({}),
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'tracks',
    versionKey: false,
  },
);

const TRACK_RETENTION_SECONDS = 60 * 60 * 24 * 180; // 180 days

trackSchema.index({ createdAt: 1 }, { expireAfterSeconds: TRACK_RETENTION_SECONDS });
trackSchema.index({ eventType: 1, createdAt: -1 });
trackSchema.index({ path: 1, createdAt: -1 });
trackSchema.index({ country: 1, createdAt: -1 });

export const TrackModel: Model<TrackDocument> =
  (mongoose.models.Track as Model<TrackDocument>) ||
  mongoose.model<TrackDocument>('Track', trackSchema);
