import mongoose, { Schema, type Model } from 'mongoose';
import { BEYOND_CATEGORIES } from '@/constants/beyond';
import sampleBeyondRaw from '@/data/samples/beyond.json';
import { beyondItemSchema } from '@/lib/validators/beyond';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { BeyondCategoryValue, BeyondImage, BeyondItemData } from '@/types/beyond';

export interface BeyondItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  category: BeyondCategoryValue;
  title: string;
  description: string;
  images: BeyondImage[];
  link: string;
  featured: boolean;
}

const beyondImageSchema = new Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
    alt: { type: String, required: true, trim: true },
    caption: { type: String, default: '', trim: true },
    aspectRatio: {
      type: String,
      enum: ['portrait', 'landscape', 'square', 'wide'],
      default: 'landscape',
    },
  },
  { _id: false },
);

const beyondItemMongooseSchema = createPortfolioSchema(
  {
    category: {
      type: String,
      enum: BEYOND_CATEGORIES,
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 600 },
    images: {
      type: [beyondImageSchema],
      default: [],
    },
    link: {
      type: String,
      default: '',
      trim: true,
    },
    featured: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { collection: 'beyond_items' },
);

beyondItemMongooseSchema.index({ status: 1, visible: 1, category: 1, featured: -1, order: 1 });

export const DEFAULT_BEYOND_ITEMS: BeyondItemData[] = (
  sampleBeyondRaw as unknown[]
).reduce<BeyondItemData[]>((acc, item) => {
  const parsed = beyondItemSchema.safeParse(item);
  if (parsed.success) {
    acc.push(parsed.data);
  }
  return acc;
}, []);

export const BeyondItemModel: Model<BeyondItemDocument> =
  (mongoose.models.BeyondItem as Model<BeyondItemDocument>) ||
  mongoose.model<BeyondItemDocument>('BeyondItem', beyondItemMongooseSchema);
