import { z } from 'zod';
import {
  ARTICLES_DEFAULT_PAGE_SIZE,
  ARTICLES_MAX_PAGE_SIZE,
} from '@/constants/articles';

const safeAssetOrUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/') ||
      val.startsWith('https://') ||
      val.startsWith('http://'),
    { message: 'Must be a relative path or http(s) URL' },
  );

export const articleSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters')
  .max(140)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain lowercase letters, numbers, and hyphens');

export const articleSeoSchema = z.object({
  title: z.string().trim().max(160).optional().default(''),
  description: z.string().trim().max(320).optional().default(''),
  ogImage: safeAssetOrUrlSchema.optional().default(''),
});

export const articleInputSchema = z.object({
  title: z.string().trim().min(4, 'Title is required').max(160),
  slug: articleSlugSchema,
  excerpt: z.string().trim().min(10, 'Excerpt is required').max(420),
  coverImage: safeAssetOrUrlSchema.optional().default(''),
  contentMarkdown: z.string().trim().min(40, 'Article content is required').max(80000),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
  category: z.string().trim().min(2).max(80).default('AI & LLM Engineering'),
  readingTime: z.number().int().min(1).max(120).optional(),
  publishedAt: z.string().trim().min(4).max(40),
  status: z.enum(['draft', 'published']).default('published'),
  linkedinUrl: safeAssetOrUrlSchema.nullable().optional().default(null),
  seo: articleSeoSchema.optional().default({ title: '', description: '', ogImage: '' }),
  relatedArticles: z.array(z.string().trim().min(1).max(140)).max(6).optional().default([]),
  views: z.number().int().min(0).optional().default(0),
});

export const articleSchema = articleInputSchema.extend({
  id: z.string().trim().min(1).max(120),
  readingTime: z.number().int().min(1).max(120),
});

export const articlesListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  tag: z.string().trim().max(48).optional(),
  category: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ARTICLES_MAX_PAGE_SIZE)
    .optional()
    .default(ARTICLES_DEFAULT_PAGE_SIZE),
});
