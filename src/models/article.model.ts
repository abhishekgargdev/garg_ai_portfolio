import mongoose, { Schema, type Document, type Model } from 'mongoose';
import sampleArticlesData from '@/data/samples/articles.json';
import type { ArticleData } from '@/types/articles';

export const DEFAULT_ARTICLES: ArticleData[] = sampleArticlesData as ArticleData[];

export interface ArticleSeoSubdoc {
  title?: string;
  description?: string;
  ogImage?: string;
}

export interface ArticleDocument extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  contentMarkdown?: string;
  tags: string[];
  category?: string;
  readingTime?: number;
  coverImage: string;
  status: 'draft' | 'published';
  visible?: boolean;
  publishedAt?: Date | string | null;
  linkedinUrl?: string | null;
  seo?: ArticleSeoSubdoc;
  relatedArticles?: string[];
  views?: number;
  createdAt: Date;
  updatedAt: Date;
}

const articleSchema = new Schema<ArticleDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    excerpt: { type: String, required: true, trim: true, maxlength: 400 },
    content: { type: String, default: '', maxlength: 40_000 },
    contentMarkdown: { type: String, default: '', maxlength: 40_000 },
    tags: { type: [String], default: [] },
    category: { type: String, default: 'AI & LLM Engineering', trim: true, maxlength: 80 },
    readingTime: { type: Number, default: 5, min: 1 },
    coverImage: { type: String, default: '', trim: true, maxlength: 1000 },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    visible: { type: Boolean, default: true, index: true },
    publishedAt: { type: Date, default: null },
    linkedinUrl: { type: String, default: null, maxlength: 1000 },
    seo: {
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      ogImage: { type: String, default: '' },
    },
    relatedArticles: { type: [String], default: [] },
    views: { type: Number, default: 0, min: 0 },
  },
  {
    collection: 'articles',
    timestamps: true,
  },
);

articleSchema.index({ status: 1, visible: 1, publishedAt: -1 });
articleSchema.index({ createdAt: -1 });

export const ArticleModel: Model<ArticleDocument> =
  (mongoose.models.Article as Model<ArticleDocument>) ||
  mongoose.model<ArticleDocument>('Article', articleSchema);
