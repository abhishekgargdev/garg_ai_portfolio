import mongoose, { Schema, type Model } from 'mongoose';
import { AI_PROVIDERS, AI_TASKS, type AiProviderName, type AiTaskType } from '@/constants/ai';

export interface AiUsageDocument {
  _id: mongoose.Types.ObjectId;
  task: AiTaskType;
  provider: AiProviderName;
  maskedKeyId: string;
  modelName: string;
  success: boolean;
  latencyMs: number;
  tokens?: number;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

const aiUsageSchema = new Schema<AiUsageDocument>(
  {
    task: { type: String, enum: AI_TASKS, required: true, index: true },
    provider: { type: String, enum: AI_PROVIDERS, required: true, index: true },
    maskedKeyId: { type: String, required: true },
    modelName: { type: String, required: true },
    success: { type: Boolean, required: true, index: true },
    latencyMs: { type: Number, required: true, min: 0 },
    tokens: { type: Number, min: 0 },
    error: { type: String },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

aiUsageSchema.index({ createdAt: -1 });
aiUsageSchema.index({ task: 1, provider: 1, createdAt: -1 });

export const AiUsageModel: Model<AiUsageDocument> =
  (mongoose.models.AiUsage as Model<AiUsageDocument>) ||
  mongoose.model<AiUsageDocument>('AiUsage', aiUsageSchema);
