import mongoose, { Schema, type Model } from 'mongoose';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';

export interface SectionItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  sectionKey: string;
  payload: Record<string, unknown>;
}

const sectionItemSchema = createPortfolioSchema({
  sectionKey: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  payload: {
    type: Schema.Types.Mixed,
    required: true,
    default: () => ({}),
  },
});

sectionItemSchema.index({ sectionKey: 1, status: 1, visible: 1, order: 1 });
sectionItemSchema.index({ sectionKey: 1, order: 1 });

/**
 * Unified Mongoose model backing the generic section engine until dedicated section models are registered.
 * Dedicated models can also plug directly into SectionConfig.model later with zero API changes.
 */
export const SectionItemModel: Model<SectionItemDocument> =
  (mongoose.models.SectionItem as Model<SectionItemDocument>) ||
  mongoose.model<SectionItemDocument>('SectionItem', sectionItemSchema);
