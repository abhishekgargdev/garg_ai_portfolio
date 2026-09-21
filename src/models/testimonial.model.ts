import mongoose, { type Model } from 'mongoose';
import { TESTIMONIAL_RELATIONS, type TestimonialRelation } from '@/constants/credentials';
import sampleTestimonialsRaw from '@/data/samples/testimonials.json';
import { testimonialItemSchema } from '@/lib/validators/credentials';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { TestimonialItemData } from '@/types/credentials';

export interface TestimonialItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  role: string;
  company: string;
  avatar: string;
  quote: string;
  rating: number;
  relation: TestimonialRelation;
  linkedinUrl: string;
  featured: boolean;
}

const testimonialMongooseSchema = createPortfolioSchema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    role: { type: String, required: true, trim: true, maxlength: 100 },
    company: { type: String, required: true, trim: true, maxlength: 100 },
    avatar: { type: String, default: '', trim: true },
    quote: { type: String, required: true, trim: true, maxlength: 1200 },
    rating: { type: Number, default: 5, min: 1, max: 5 },
    relation: {
      type: String,
      enum: TESTIMONIAL_RELATIONS,
      default: 'colleague',
      index: true,
    },
    linkedinUrl: { type: String, default: '', trim: true },
    featured: { type: Boolean, default: false, index: true },
  },
  { collection: 'testimonial_items' },
);

testimonialMongooseSchema.index({ status: 1, visible: 1, featured: -1, order: 1 });

export const DEFAULT_TESTIMONIAL_ITEMS: TestimonialItemData[] = (
  sampleTestimonialsRaw as unknown[]
).reduce<TestimonialItemData[]>((acc, raw) => {
  const parsed = testimonialItemSchema.safeParse(raw);
  if (parsed.success) acc.push(parsed.data);
  return acc;
}, []);

export const TestimonialItemModel: Model<TestimonialItemDocument> =
  (mongoose.models.TestimonialItem as Model<TestimonialItemDocument>) ||
  mongoose.model<TestimonialItemDocument>('TestimonialItem', testimonialMongooseSchema);
