import mongoose, { Schema, type Model } from 'mongoose';
import {
  LEARNING_COACH_STATUSES,
  LEARNING_DIFFICULTIES,
  LEARNING_DOMAINS,
  LEARNING_QUESTION_TYPES,
  LEARNING_TOPIC_CATEGORIES,
  type ExplainStyle,
  type LearningCoachStatus,
  type LearningDifficulty,
  type LearningDomain,
  type LearningTopicCategory,
} from '@/constants/learning';
import type {
  LearningFollowUpMessage,
  LearningLesson,
  LearningQuestion,
  LearningResource,
} from '@/types/learning';

export interface LearningTopicDocument {
  _id: mongoose.Types.ObjectId;
  title: string;
  normalizedTitle: string;
  category: LearningTopicCategory;
  difficulty: LearningDifficulty;
  domain: LearningDomain;
  why: string;
  estimatedMinutes: number;
  status: LearningCoachStatus;
  scheduledDate: string;
  reviewStage: number;
  lesson: LearningLesson | null;
  explainVariants: Partial<Record<ExplainStyle, string>>;
  questions: LearningQuestion[];
  resources: LearningResource[];
  followUpChat: LearningFollowUpMessage[];
  notes: string;
  quizScore: number | null;
  completedAt: Date | null;
  nextReviewAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const learningQuestionSubSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    type: { type: String, enum: LEARNING_QUESTION_TYPES, required: true },
    prompt: { type: String, required: true, trim: true },
    options: { type: [String], default: [] },
    correctOptionIndex: { type: Number, default: null },
    modelAnswer: { type: String, default: '' },
    userAnswer: { type: String, default: '' },
    score: { type: Number, min: 0, max: 100, default: null },
    feedback: { type: String, default: '' },
    gradedAt: { type: String, default: null },
  },
  { _id: false },
);

const learningResourceSubSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    sourceName: { type: String, default: 'Official Docs', trim: true, maxlength: 120 },
    url: { type: String, default: '', trim: true, maxlength: 500 },
    resourceType: {
      type: String,
      enum: ['docs', 'paper', 'guide', 'spec', 'book'],
      default: 'docs',
    },
    verifyLink: { type: Boolean, default: true },
    note: { type: String, default: '', trim: true, maxlength: 240 },
  },
  { _id: false },
);

const learningChatSubSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { _id: false },
);

const learningTopicSchema = new Schema<LearningTopicDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    normalizedTitle: { type: String, required: true, trim: true, maxlength: 200, index: true },
    category: { type: String, enum: LEARNING_TOPIC_CATEGORIES, required: true, index: true },
    difficulty: { type: String, enum: LEARNING_DIFFICULTIES, default: 'advanced' },
    domain: { type: String, enum: LEARNING_DOMAINS, default: 'Backend', index: true },
    why: { type: String, required: true, trim: true, maxlength: 600 },
    estimatedMinutes: { type: Number, default: 25, min: 5, max: 180 },
    status: { type: String, enum: LEARNING_COACH_STATUSES, default: 'new', index: true },
    scheduledDate: { type: String, required: true, trim: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    reviewStage: { type: Number, default: 0, min: 0, max: 10 },
    lesson: { type: Schema.Types.Mixed, default: null },
    explainVariants: { type: Schema.Types.Mixed, default: {} },
    questions: { type: [learningQuestionSubSchema], default: [] },
    resources: { type: [learningResourceSubSchema], default: [] },
    followUpChat: { type: [learningChatSubSchema], default: [] },
    notes: { type: String, default: '', maxlength: 12_000 },
    quizScore: { type: Number, min: 0, max: 100, default: null },
    completedAt: { type: Date, default: null, index: true },
    nextReviewAt: { type: Date, default: null, index: true },
  },
  {
    collection: 'learning_topics',
    timestamps: true,
    versionKey: false,
  },
);

learningTopicSchema.index({ scheduledDate: -1, createdAt: -1 });
learningTopicSchema.index({ status: 1, nextReviewAt: 1 });

export const LearningTopicModel: Model<LearningTopicDocument> =
  (mongoose.models.LearningTopic as Model<LearningTopicDocument>) ||
  mongoose.model<LearningTopicDocument>('LearningTopic', learningTopicSchema);
