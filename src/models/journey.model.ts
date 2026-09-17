import mongoose, { Schema, type Model } from 'mongoose';
import { JOURNEY_MILESTONE_TYPES } from '@/constants/journey';
import sampleJourneyRaw from '@/data/samples/journey.json';
import { journeyItemSchema } from '@/lib/validators/journey';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { JourneyImage, JourneyItemData, JourneyMilestoneTypeValue } from '@/types/journey';

export interface JourneyItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  period: string;
  title: string;
  story: string;
  milestoneType: JourneyMilestoneTypeValue;
  image: JourneyImage | null;
  tags: string[];
}

const journeyImageSchema = new Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
    alt: { type: String, required: true, trim: true },
    caption: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const journeyItemMongooseSchema = createPortfolioSchema(
  {
    period: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    story: { type: String, required: true, trim: true, maxlength: 4000 },
    milestoneType: {
      type: String,
      enum: JOURNEY_MILESTONE_TYPES,
      required: true,
      index: true,
    },
    image: {
      type: journeyImageSchema,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  { collection: 'journey_items' },
);

journeyItemMongooseSchema.index({ status: 1, visible: 1, milestoneType: 1, order: 1 });

export const DEFAULT_JOURNEY_ITEMS: JourneyItemData[] = (
  sampleJourneyRaw as unknown[]
).reduce<JourneyItemData[]>((acc, item) => {
  const parsed = journeyItemSchema.safeParse(item);
  if (parsed.success) {
    acc.push(parsed.data);
  }
  return acc;
}, []);

export const JourneyItemModel: Model<JourneyItemDocument> =
  (mongoose.models.JourneyItem as Model<JourneyItemDocument>) ||
  mongoose.model<JourneyItemDocument>('JourneyItem', journeyItemMongooseSchema);
