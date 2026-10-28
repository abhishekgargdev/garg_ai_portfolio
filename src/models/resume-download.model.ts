import mongoose, { Schema, type Model } from 'mongoose';

/**
 * Privacy-first resume download analytics event.
 * Stores no IP addresses or personal identifiers.
 */
export interface ResumeDownloadDocument {
  _id: mongoose.Types.ObjectId;
  referrerHost: string | null;
  source: string;
  createdAt: Date;
}

const resumeDownloadSchema = new Schema<ResumeDownloadDocument>(
  {
    referrerHost: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    source: {
      type: String,
      default: 'hero',
      trim: true,
      maxlength: 40,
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

resumeDownloadSchema.index({ createdAt: -1 });

export const ResumeDownloadModel: Model<ResumeDownloadDocument> =
  (mongoose.models.ResumeDownload as Model<ResumeDownloadDocument>) ||
  mongoose.model<ResumeDownloadDocument>('ResumeDownload', resumeDownloadSchema);
