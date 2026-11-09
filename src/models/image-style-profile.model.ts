import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  DEFAULT_IMAGE_STYLE_PROFILE,
  IMAGE_ASPECT_RATIOS,
  type ImageAspectRatio,
} from '@/constants/linkedin-images';

export interface ImageStyleProfileDocument extends Document {
  singletonKey: 'linkedin-image-style';
  brandDescription: string;
  defaultAspectRatio: ImageAspectRatio;
  preferredStyles: string[];
  forbiddenElements: string[];
  colorPalette: string[];
  createdAt: Date;
  updatedAt: Date;
}

const ImageStyleProfileSchema = new Schema<ImageStyleProfileDocument>(
  {
    singletonKey: {
      type: String,
      enum: ['linkedin-image-style'],
      default: 'linkedin-image-style',
      unique: true,
    },
    brandDescription: {
      type: String,
      default: DEFAULT_IMAGE_STYLE_PROFILE.brandDescription,
      maxlength: 1200,
    },
    defaultAspectRatio: {
      type: String,
      enum: IMAGE_ASPECT_RATIOS,
      default: DEFAULT_IMAGE_STYLE_PROFILE.defaultAspectRatio,
    },
    preferredStyles: {
      type: [String],
      default: () => [...DEFAULT_IMAGE_STYLE_PROFILE.preferredStyles],
    },
    forbiddenElements: {
      type: [String],
      default: () => [...DEFAULT_IMAGE_STYLE_PROFILE.forbiddenElements],
    },
    colorPalette: {
      type: [String],
      default: () => [...DEFAULT_IMAGE_STYLE_PROFILE.colorPalette],
    },
  },
  {
    collection: 'linkedin_image_style_profiles',
    timestamps: true,
  },
);

export const ImageStyleProfileModel: Model<ImageStyleProfileDocument> =
  (mongoose.models.ImageStyleProfile as Model<ImageStyleProfileDocument>) ||
  mongoose.model<ImageStyleProfileDocument>('ImageStyleProfile', ImageStyleProfileSchema);
