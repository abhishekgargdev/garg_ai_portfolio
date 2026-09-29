import type { z } from 'zod';
import type {
  articleInputSchema,
  articleSchema,
  articleSeoSchema,
  articlesListQuerySchema,
} from '@/lib/validators/articles';

export type ArticleSeoData = z.infer<typeof articleSeoSchema>;
export type ArticleInput = z.infer<typeof articleInputSchema>;
export type ArticleData = z.infer<typeof articleSchema>;
export type ArticlesListQuery = z.infer<typeof articlesListQuerySchema>;

export interface ArticleNavLink {
  slug: string;
  title: string;
  category: string;
  publishedAt: string;
}

export interface ArticleFilterFacets {
  tags: string[];
  categories: string[];
}

export interface PaginatedArticlesResult {
  items: ArticleData[];
  facets: ArticleFilterFacets;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ArticleDetailPayload {
  article: ArticleData;
  relatedArticles: ArticleData[];
  previousArticle: ArticleNavLink | null;
  nextArticle: ArticleNavLink | null;
}
