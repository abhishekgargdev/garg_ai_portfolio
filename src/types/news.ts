import type { z } from 'zod';
import type { NewsCategory, NewsMode } from '@/constants/news';
import type {
  extraRssFeedSchema,
  newsAiItemSchema,
  newsEngineSettingsSchema,
  newsIdeaRecordSchema,
  newsItemPatchSchema,
  newsQueryFilterSchema,
  newsRefreshRequestSchema,
  newsSettingsPatchSchema,
} from '@/lib/validators/news';

export type NewsAiItem = z.infer<typeof newsAiItemSchema>;
export type ExtraRssFeed = z.infer<typeof extraRssFeedSchema>;
export type NewsEngineSettings = z.infer<typeof newsEngineSettingsSchema>;
export type NewsSettingsPatchInput = z.infer<typeof newsSettingsPatchSchema>;
export type NewsQueryFilterInput = z.infer<typeof newsQueryFilterSchema>;
export type NewsRefreshRequestInput = z.infer<typeof newsRefreshRequestSchema>;
export type NewsItemPatchInput = z.infer<typeof newsItemPatchSchema>;
export type NewsIdeaRecord = z.infer<typeof newsIdeaRecordSchema>;

export interface GroundedBudgetStatus {
  dateIst: string;
  used: number;
  limit: number;
  remaining: number;
  exhausted: boolean;
}

export interface NewsFeedResponseData {
  items: NewsIdeaRecord[];
  counts: Record<string, number>;
  settings: NewsEngineSettings;
  effectiveMode: NewsMode;
  rssOnlyReason: string | null;
  budget: GroundedBudgetStatus;
  lastFetchedAt: string | null;
  providersByCategory: Partial<Record<NewsCategory, string>>;
}

export interface NewsRefreshSummary {
  refreshedCategories: NewsCategory[];
  skippedCategories: NewsCategory[];
  inserted: number;
  totalProcessed: number;
  effectiveMode: NewsMode;
  rssOnlyReason: string | null;
  budget: GroundedBudgetStatus;
  providersByCategory: Partial<Record<NewsCategory, string>>;
  durationMs: number;
}
