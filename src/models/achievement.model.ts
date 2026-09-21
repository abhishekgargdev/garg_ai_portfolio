import mongoose, { Schema, type Model } from 'mongoose';
import { ACHIEVEMENT_CATEGORIES, type AchievementCategory } from '@/constants/credentials';
import sampleAchievementsRaw from '@/data/samples/achievements.json';
import { achievementItemSchema } from '@/lib/validators/credentials';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type { AchievementItemData, AchievementMetric } from '@/types/credentials';

export interface AchievementItemDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  date: Date;
  metric: AchievementMetric | null;
  category: AchievementCategory;
  image: string;
  link: string;
}

const metricSubSchema = new Schema(
  {
    value: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const achievementMongooseSchema = createPortfolioSchema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 600 },
    date: { type: Date, required: true, index: true },
    metric: { type: metricSubSchema, default: null },
    category: {
      type: String,
      enum: ACHIEVEMENT_CATEGORIES,
      default: 'engineering',
      index: true,
    },
    image: { type: String, default: '', trim: true },
    link: { type: String, default: '', trim: true },
  },
  { collection: 'achievement_items' },
);

export const DEFAULT_ACHIEVEMENT_ITEMS: AchievementItemData[] = (
  sampleAchievementsRaw as unknown[]
).reduce<AchievementItemData[]>((acc, raw) => {
  const parsed = achievementItemSchema.safeParse(raw);
  if (parsed.success) acc.push(parsed.data);
  return acc;
}, []);

export const AchievementItemModel: Model<AchievementItemDocument> =
  (mongoose.models.AchievementItem as Model<AchievementItemDocument>) ||
  mongoose.model<AchievementItemDocument>('AchievementItem', achievementMongooseSchema);
