import mongoose, { Schema, type Model } from 'mongoose';
import type { SystemDesignReview } from '@/types/learning';

export interface SystemDesignAttemptDocument {
  _id: mongoose.Types.ObjectId;
  problemSlug: string;
  problemTitle: string;
  answers: {
    requirements: string;
    estimates: string;
    api: string;
    dataModel: string;
    architecture: string;
    tradeoffs: string;
  };
  review: SystemDesignReview | null;
  status: 'draft' | 'reviewed';
  createdAt: Date;
  updatedAt: Date;
}

const systemDesignAttemptSchema = new Schema<SystemDesignAttemptDocument>(
  {
    problemSlug: { type: String, required: true, trim: true, unique: true, maxlength: 80 },
    problemTitle: { type: String, required: true, trim: true, maxlength: 140 },
    answers: {
      requirements: { type: String, default: '', maxlength: 5000 },
      estimates: { type: String, default: '', maxlength: 5000 },
      api: { type: String, default: '', maxlength: 5000 },
      dataModel: { type: String, default: '', maxlength: 5000 },
      architecture: { type: String, default: '', maxlength: 6000 },
      tradeoffs: { type: String, default: '', maxlength: 5000 },
    },
    review: { type: Schema.Types.Mixed, default: null },
    status: { type: String, enum: ['draft', 'reviewed'], default: 'draft' },
  },
  {
    collection: 'system_design_attempts',
    timestamps: true,
    versionKey: false,
  },
);

export const SystemDesignAttemptModel: Model<SystemDesignAttemptDocument> =
  (mongoose.models.SystemDesignAttempt as Model<SystemDesignAttemptDocument>) ||
  mongoose.model<SystemDesignAttemptDocument>('SystemDesignAttempt', systemDesignAttemptSchema);
