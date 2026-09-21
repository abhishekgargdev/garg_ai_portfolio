import mongoose, { type Model } from 'mongoose';
import sampleEducationRaw from '@/data/samples/education.json';
import { educationItemSchema } from '@/lib/validators/credentials';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { EducationItemData } from '@/types/credentials';

export interface EducationItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  institution: string;
  degree: string;
  field: string;
  start: Date;
  end: Date | null;
  grade: string;
  description: string;
  logo: string;
  coursework: string[];
}

const educationMongooseSchema = createPortfolioSchema(
  {
    institution: { type: String, required: true, trim: true, maxlength: 140 },
    degree: { type: String, required: true, trim: true, maxlength: 120 },
    field: { type: String, required: true, trim: true, maxlength: 120 },
    start: { type: Date, required: true, index: true },
    end: { type: Date, default: null },
    grade: { type: String, default: '', trim: true, maxlength: 60 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    logo: { type: String, default: '', trim: true },
    coursework: { type: [String], default: [] },
  },
  { collection: 'education_items' },
);

export const DEFAULT_EDUCATION_ITEMS: EducationItemData[] = (
  sampleEducationRaw as unknown[]
).reduce<EducationItemData[]>((acc, raw) => {
  const parsed = educationItemSchema.safeParse(raw);
  if (parsed.success) acc.push(parsed.data);
  return acc;
}, []);

export const EducationItemModel: Model<EducationItemDocument> =
  (mongoose.models.EducationItem as Model<EducationItemDocument>) ||
  mongoose.model<EducationItemDocument>('EducationItem', educationMongooseSchema);
