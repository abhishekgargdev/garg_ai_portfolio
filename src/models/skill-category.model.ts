import mongoose, { Schema, type Model } from 'mongoose';
import { SKILL_LEVEL_MAX, SKILL_LEVEL_MIN } from '@/constants/skills';
import sampleSkillsRaw from '@/data/samples/skills.json';
import { skillCategorySchema } from '@/lib/validators/skills';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { SkillCategoryData, SkillItemData } from '@/types/skills';

export interface SkillCategoryDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  name: string;
  icon: string;
  skills: SkillItemData[];
}

const skillItemMongooseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 64 },
    iconKey: { type: String, required: true, trim: true, maxlength: 64 },
    level: {
      type: Number,
      required: true,
      min: SKILL_LEVEL_MIN,
      max: SKILL_LEVEL_MAX,
    },
    yearsUsed: {
      type: Number,
      required: true,
      min: 0,
      max: 30,
      default: 1,
    },
    featured: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false },
);

const skillCategoryMongooseSchema = createPortfolioSchema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80, index: true },
    icon: { type: String, required: true, trim: true, maxlength: 40, default: 'code' },
    skills: {
      type: [skillItemMongooseSchema],
      default: [],
    },
  },
  { collection: 'skill_categories' },
);


export const DEFAULT_SKILL_CATEGORIES: SkillCategoryData[] = (
  sampleSkillsRaw as unknown[]
).reduce<SkillCategoryData[]>((acc, item) => {
  const parsed = skillCategorySchema.safeParse(item);
  if (parsed.success) {
    acc.push(parsed.data);
  }
  return acc;
}, []);

export const SkillCategoryModel: Model<SkillCategoryDocument> =
  (mongoose.models.SkillCategory as Model<SkillCategoryDocument>) ||
  mongoose.model<SkillCategoryDocument>('SkillCategory', skillCategoryMongooseSchema);
