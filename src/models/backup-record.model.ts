import mongoose, { Schema, type Model } from 'mongoose';
import type { BackupCollectionKey } from '@/constants/system';

export interface BackupRecordDocument {
  _id: mongoose.Types.ObjectId;
  schemaVersion: string;
  trigger: 'manual' | 'cron';
  collections: BackupCollectionKey[];
  totalDocuments: number;
  bytes: number;
  cloudinaryUrl: string | null;
  cloudinaryPublicId: string | null;
  createdBy: string;
  createdAt: Date;
}

const backupRecordSchema = new Schema<BackupRecordDocument>(
  {
    schemaVersion: { type: String, required: true, trim: true, maxlength: 20 },
    trigger: { type: String, enum: ['manual', 'cron'], default: 'manual' },
    collections: { type: [String], default: () => [] },
    totalDocuments: { type: Number, default: 0, min: 0 },
    bytes: { type: Number, default: 0, min: 0 },
    cloudinaryUrl: { type: String, default: null },
    cloudinaryPublicId: { type: String, default: null },
    createdBy: { type: String, default: 'admin', trim: true, maxlength: 160 },
    createdAt: { type: Date, default: Date.now },
  },
  {
    collection: 'backup_records',
    versionKey: false,
  },
);

backupRecordSchema.index({ createdAt: -1 });

export const BackupRecordModel: Model<BackupRecordDocument> =
  (mongoose.models.BackupRecord as Model<BackupRecordDocument>) ||
  mongoose.model<BackupRecordDocument>('BackupRecord', backupRecordSchema);
