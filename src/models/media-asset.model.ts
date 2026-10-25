import mongoose, { Schema, type Model } from 'mongoose';

export interface MediaAssetDocument {
  _id: mongoose.Types.ObjectId;
  publicId: string;
  url: string;
  displayName: string;
  folder: string;
  resourceType: 'image' | 'video' | 'raw';
  format: string;
  bytes: number;
  width?: number;
  height?: number;
  tags: string[];
  alt: string;
  createdAt: Date;
  updatedAt: Date;
}

const mediaAssetSchema = new Schema<MediaAssetDocument>(
  {
    publicId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 260,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    folder: {
      type: String,
      default: 'general',
      trim: true,
      maxlength: 80,
      index: true,
    },
    resourceType: {
      type: String,
      enum: ['image', 'video', 'raw'],
      default: 'image',
      index: true,
    },
    format: {
      type: String,
      default: 'webp',
      trim: true,
      maxlength: 20,
    },
    bytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    width: { type: Number },
    height: { type: Number },
    tags: {
      type: [String],
      default: () => [],
      index: true,
    },
    alt: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
  },
  {
    collection: 'media_assets',
    timestamps: true,
    versionKey: false,
  },
);

mediaAssetSchema.index({ createdAt: -1 });
mediaAssetSchema.index({ folder: 1, resourceType: 1, createdAt: -1 });

export const MediaAssetModel: Model<MediaAssetDocument> =
  (mongoose.models.MediaAsset as Model<MediaAssetDocument>) ||
  mongoose.model<MediaAssetDocument>('MediaAsset', mediaAssetSchema);
