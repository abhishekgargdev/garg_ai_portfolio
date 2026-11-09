import { z } from 'zod';
import {
  DEFAULT_BLOCKED_NEWS_DOMAINS,
  NEWS_CATEGORIES,
  NEWS_DEFAULT_COMPANY_MAX_AGE_DAYS,
  NEWS_DEFAULT_DAILY_GROUNDED_BUDGET,
  NEWS_DEFAULT_ITEMS_PER_CATEGORY,
  NEWS_DEFAULT_MAX_AGE_DAYS,
  NEWS_MODES,
  NEWS_SOURCE_TYPES,
  type NewsCategory,
} from '@/constants/news';

const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((value) => value.startsWith('https://') || value.startsWith('http://'), {
    message: 'Only http:// and https:// URLs are allowed',
  });

export const newsAiItemSchema = z.object({
  title: z.string().trim().min(5).max(260),
  summary: z.string().trim().min(10).max(600),
  sourceName: z.string().trim().min(1).max(120),
  sourceUrl: httpUrlSchema,
  publishedAt: z.string().trim().nullable().optional(),
  whyItMatters: z.string().trim().min(5).max(320),
  postAngle: z.string().trim().min(5).max(320),
});

export const newsAiArraySchema = z.array(newsAiItemSchema).max(12);

export const newsRssRankedItemSchema = z.object({
  index: z.number().int().min(0),
  title: z.string().trim().min(5).max(260).optional(),
  summary: z.string().trim().min(10).max(600),
  whyItMatters: z.string().trim().min(5).max(320),
  postAngle: z.string().trim().min(5).max(320),
  relevanceScore: z.number().min(0).max(100).optional(),
});

export const newsRssRankedArraySchema = z.array(newsRssRankedItemSchema).max(20);

export const newsCelebrationAngleSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().trim().min(1),
      wish: z.string().trim().min(10).max(320),
      whyItMatters: z.string().trim().min(5).max(260),
      postAngle: z.string().trim().min(5).max(280),
    }),
  ),
});

export const extraRssFeedSchema = z.object({
  label: z.string().trim().min(1).max(80),
  url: httpUrlSchema,
  category: z.enum(NEWS_CATEGORIES).default('tech-ai'),
});

export const newsEngineSettingsSchema = z.object({
  enabledCategories: z
    .array(z.enum(NEWS_CATEGORIES))
    .min(1)
    .default([...NEWS_CATEGORIES]),
  keywords: z
    .array(z.string().trim().min(1).max(60))
    .max(40)
    .default(['Next.js', 'TypeScript', 'LLM', 'RAG', 'Node.js', 'Python', 'Fintech India', 'AWS']),
  regions: z.array(z.string().trim().min(1).max(40)).max(10).default(['India', 'Global']),
  maxAgeDays: z.number().int().min(1).max(14).default(NEWS_DEFAULT_MAX_AGE_DAYS),
  companyMaxAgeDays: z.number().int().min(1).max(30).default(NEWS_DEFAULT_COMPANY_MAX_AGE_DAYS),
  itemsPerCategory: z.number().int().min(1).max(12).default(NEWS_DEFAULT_ITEMS_PER_CATEGORY),
  blockedDomains: z
    .array(z.string().trim().toLowerCase().min(3).max(120))
    .max(100)
    .default([...DEFAULT_BLOCKED_NEWS_DOMAINS]),
  extraRssFeeds: z.array(extraRssFeedSchema).max(30).default([]),
  dailyGroundedBudget: z
    .number()
    .int()
    .min(0)
    .max(50)
    .default(NEWS_DEFAULT_DAILY_GROUNDED_BUDGET),
  useGrokSearch: z.boolean().default(false),
  newsMode: z.enum(NEWS_MODES).default('ai-grounded'),
});

export const newsSettingsPatchSchema = newsEngineSettingsSchema.partial();

export const newsQueryFilterSchema = z.object({
  category: z.enum([...NEWS_CATEGORIES, 'all', 'saved']).optional().default('all'),
  search: z.string().trim().max(120).optional().default(''),
  verifiedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  includeDismissed: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const newsRefreshRequestSchema = z.object({
  categories: z.array(z.enum(NEWS_CATEGORIES)).min(1).max(NEWS_CATEGORIES.length).optional(),
  force: z.boolean().optional().default(true),
  modeOverride: z.enum(NEWS_MODES).optional(),
});

export const newsItemPatchSchema = z.object({
  saved: z.boolean().optional(),
  dismissed: z.boolean().optional(),
  used: z.boolean().optional(),
  verified: z.boolean().optional(),
  blockDomain: z.boolean().optional(),
});

export const newsIdeaRecordSchema = z.object({
  id: z.string(),
  urlHash: z.string(),
  sourceType: z.enum(NEWS_SOURCE_TYPES),
  title: z.string(),
  summary: z.string(),
  sourceName: z.string(),
  sourceUrl: z.string(),
  finalUrl: z.string(),
  domain: z.string(),
  publishedAt: z.string().nullable(),
  category: z.enum(NEWS_CATEGORIES),
  whyItMatters: z.string(),
  postAngle: z.string(),
  score: z.number(),
  verified: z.boolean(),
  provider: z.string(),
  fetchedAt: z.string(),
  used: z.boolean(),
  saved: z.boolean(),
  dismissed: z.boolean(),
  companyId: z.string().nullable().optional(),
  companyName: z.string().nullable().optional(),
  groundingQueries: z.array(z.string()).optional(),
});

export const DEFAULT_NEWS_ENGINE_SETTINGS = newsEngineSettingsSchema.parse({});

export function isValidNewsCategory(value: string): value is NewsCategory {
  return (NEWS_CATEGORIES as readonly string[]).includes(value);
}
