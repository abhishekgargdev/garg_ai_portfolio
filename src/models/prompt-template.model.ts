import mongoose, { Schema, type Model } from 'mongoose';
import { AI_TASKS, type AiTaskType } from '@/constants/ai';

export interface PromptVersionSubdoc {
  version: number;
  systemPrompt: string;
  note: string;
  updatedBy: string;
  createdAt: Date;
}

export interface PromptTemplateDocument {
  _id: mongoose.Types.ObjectId;
  task: AiTaskType;
  systemPrompt: string;
  currentVersion: number;
  versions: PromptVersionSubdoc[];
  createdAt: Date;
  updatedAt: Date;
}

const promptVersionSchema = new Schema<PromptVersionSubdoc>(
  {
    version: { type: Number, required: true, min: 1 },
    systemPrompt: { type: String, required: true },
    note: { type: String, default: '' },
    updatedBy: { type: String, default: 'admin' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const promptTemplateSchema = new Schema<PromptTemplateDocument>(
  {
    task: {
      type: String,
      enum: AI_TASKS,
      required: true,
      unique: true,
    },
    systemPrompt: {
      type: String,
      required: true,
    },
    currentVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    versions: {
      type: [promptVersionSchema],
      default: () => [],
    },
  },
  {
    collection: 'prompt_templates',
    timestamps: true,
    versionKey: false,
  },
);

export const PromptTemplateModel: Model<PromptTemplateDocument> =
  (mongoose.models.PromptTemplate as Model<PromptTemplateDocument>) ||
  mongoose.model<PromptTemplateDocument>('PromptTemplate', promptTemplateSchema);
