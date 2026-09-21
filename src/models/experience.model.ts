import mongoose, { Schema, type Model } from 'mongoose';
import { EXPERIENCE_EMPLOYMENT_TYPES, type EmploymentType } from '@/constants/credentials';
import sampleExperienceRaw from '@/data/samples/experience.json';
import { experienceItemSchema } from '@/lib/validators/credentials';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type {
  ExperienceItemData,
  ExperiencePromotion,
  ExperienceTechnology,
} from '@/types/credentials';

export interface ExperienceItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  company: string;
  logo: string;
  role: string;
  employmentType: EmploymentType;
  location: string;
  start: Date;
  end: Date | null;
  summary: string;
  achievements: string[];
  technologies: ExperienceTechnology[];
  projectsLinked: string[];
  promotions: ExperiencePromotion[];
  companyUrl: string;
}

const promotionSubSchema = new Schema(
  {
    level: { type: String, required: true, trim: true },
    date: { type: String, required: true, trim: true },
    note: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const technologySubSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    iconKey: { type: String, default: 'code', trim: true },
  },
  { _id: false },
);

const experienceMongooseSchema = createPortfolioSchema(
  {
    company: { type: String, required: true, trim: true, maxlength: 120 },
    logo: { type: String, default: '', trim: true },
    role: { type: String, required: true, trim: true, maxlength: 120 },
    employmentType: {
      type: String,
      enum: EXPERIENCE_EMPLOYMENT_TYPES,
      default: 'full-time',
    },
    location: { type: String, required: true, trim: true, maxlength: 100 },
    start: { type: Date, required: true, index: true },
    end: { type: Date, default: null },
    summary: { type: String, required: true, trim: true, maxlength: 1200 },
    achievements: { type: [String], default: [] },
    technologies: { type: [technologySubSchema], default: [] },
    projectsLinked: { type: [String], default: [] },
    promotions: { type: [promotionSubSchema], default: [] },
    companyUrl: { type: String, default: '', trim: true },
  },
  { collection: 'experience_items' },
);

export const DEFAULT_EXPERIENCE_ITEMS: ExperienceItemData[] = (
  sampleExperienceRaw as unknown[]
).reduce<ExperienceItemData[]>((acc, raw) => {
  const parsed = experienceItemSchema.safeParse(raw);
  if (parsed.success) acc.push(parsed.data);
  return acc;
}, []);

export const ExperienceItemModel: Model<ExperienceItemDocument> =
  (mongoose.models.ExperienceItem as Model<ExperienceItemDocument>) ||
  mongoose.model<ExperienceItemDocument>('ExperienceItem', experienceMongooseSchema);
