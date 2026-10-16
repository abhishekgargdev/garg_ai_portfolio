import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface ReplyTemplateDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  category: string;
  subject: string;
  body: string;
  variables: string[];
  createdAt: Date;
  updatedAt: Date;
}

const replyTemplateMongooseSchema = new Schema<ReplyTemplateDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    category: { type: String, default: 'General', trim: true, maxlength: 40, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    body: { type: String, required: true, maxlength: 6000 },
    variables: { type: [String], default: [] },
  },
  {
    collection: 'reply_templates',
    timestamps: true,
  },
);

replyTemplateMongooseSchema.index({ category: 1, name: 1 });

export const ReplyTemplateModel: Model<ReplyTemplateDocument> =
  (mongoose.models.ReplyTemplate as Model<ReplyTemplateDocument>) ||
  mongoose.model<ReplyTemplateDocument>('ReplyTemplate', replyTemplateMongooseSchema);
