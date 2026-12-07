import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  EMAIL_TEMPLATE_CATEGORIES,
  type EmailTemplateCategory,
} from '@/lib/validators/emails';

export interface EmailTemplateDocument extends Document {
  key: string;
  label: string;
  description: string;
  category: EmailTemplateCategory;
  subjectTemplate: string;
  htmlTemplate: string;
  textTemplate: string;
  sampleDataJson: string;
  isSystem: boolean;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const emailTemplateSchema = new Schema<EmailTemplateDocument>(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    category: {
      type: String,
      enum: EMAIL_TEMPLATE_CATEGORIES,
      default: 'custom',
    },
    subjectTemplate: { type: String, required: true, maxlength: 300 },
    htmlTemplate: { type: String, required: true, maxlength: 60_000 },
    textTemplate: { type: String, default: '', maxlength: 30_000 },
    sampleDataJson: { type: String, default: '{}', maxlength: 20_000 },
    isSystem: { type: Boolean, default: false },
    updatedBy: { type: String, default: 'admin', trim: true },
  },
  { timestamps: true, versionKey: false },
);

export const EmailTemplateModel: Model<EmailTemplateDocument> =
  (mongoose.models.EmailTemplate as Model<EmailTemplateDocument>) ||
  mongoose.model<EmailTemplateDocument>('EmailTemplate', emailTemplateSchema);
