import mongoose, { Schema, type Model } from 'mongoose';
import { LEARNING_TOPIC_STATUSES, type LearningTopicStatus } from '@/constants/dashboard';

export interface LearningTopicSubDocument {
  id: string;
  title: string;
  category: string;
  estimatedMinutes: number;
  status: LearningTopicStatus;
}

export interface LearningLogDocument {
  _id: mongoose.Types.ObjectId;
  dateKey: string; // YYYY-MM-DD
  streakDays: number;
  topics: LearningTopicSubDocument[];
  createdAt: Date;
  updatedAt: Date;
}

const learningTopicSubSchema = new Schema<LearningTopicSubDocument>(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    estimatedMinutes: { type: Number, default: 20, min: 5, max: 240 },
    status: { type: String, enum: LEARNING_TOPIC_STATUSES, default: 'pending' },
  },
  { _id: false },
);

const learningLogSchema = new Schema<LearningLogDocument>(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    streakDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    topics: {
      type: [learningTopicSubSchema],
      default: [],
    },
  },
  {
    collection: 'learning_logs',
    timestamps: true,
    versionKey: false,
  },
);

learningLogSchema.index({ dateKey: -1 });

export const LearningLogModel: Model<LearningLogDocument> =
  (mongoose.models.LearningLog as Model<LearningLogDocument>) ||
  mongoose.model<LearningLogDocument>('LearningLog', learningLogSchema);
