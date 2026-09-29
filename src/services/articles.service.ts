import { ARTICLES_HOME_PREVIEW_LIMIT } from '@/constants/articles';
import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import {
  findAdjacentArticles,
  findRelatedArticles,
  queryArticles,
  sortArticlesByDateDesc,
} from '@/lib/articles';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { articleSchema } from '@/lib/validators/articles';
import { DEFAULT_ARTICLES } from '@/models/article.model';
import { articlesRepository } from '@/repositories/articles.repository';
import type {
  ArticleData,
  ArticleDetailPayload,
  ArticlesListQuery,
  PaginatedArticlesResult,
} from '@/types/articles';

async function loadAllPublishedArticles(): Promise<ArticleData[]> {
  if (!isDatabaseConfigured()) {
    return sortArticlesByDateDesc(DEFAULT_ARTICLES);
  }

  try {
    const docs = await articlesRepository.listPublished();
    if (docs.length === 0) {
      return sortArticlesByDateDesc(DEFAULT_ARTICLES);
    }

    const validated = docs.reduce<ArticleData[]>((acc, item) => {
      const parsed = articleSchema.safeParse(item);
      if (parsed.success) acc.push(parsed.data);
      return acc;
    }, []);

    return sortArticlesByDateDesc(validated);
  } catch (err) {
    logger.warn('Falling back to sample Articles data because MongoDB query failed', {
      error: err,
    });
    return sortArticlesByDateDesc(DEFAULT_ARTICLES);
  }
}

export const articlesService = {
  /**
   * Returns paginated, filtered public articles plus tag/category facets via Upstash Redis cache.
   */
  async getPublicArticles(
    query: Partial<ArticlesListQuery> = {},
  ): Promise<{ result: PaginatedArticlesResult; cached: boolean }> {
    const cacheKey = CACHE_KEYS.publicArticles(
      query.q,
      query.tag,
      query.category,
      query.page,
      query.limit,
    );

    const cachedResult = await getOrSet<PaginatedArticlesResult>(
      cacheKey,
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const allArticles = await loadAllPublishedArticles();
        return queryArticles(allArticles, query);
      },
      [CACHE_KEYS.publicSectionPrefix('articles')],
    );

    return { result: cachedResult.value, cached: cachedResult.cached };
  },

  /**
   * Returns the latest 3 published articles for the Home page preview section.
   */
  async getLatestArticlesForHome(): Promise<{ items: ArticleData[]; total: number; cached: boolean }> {
    const { result, cached } = await this.getPublicArticles({
      page: 1,
      limit: ARTICLES_HOME_PREVIEW_LIMIT,
    });
    return { items: result.items, total: result.total, cached };
  },

  /**
   * Returns a single article detail payload including related articles and previous/next links.
   * Throws AppError(NOT_FOUND, 404) if no published article matches the slug.
   */
  async getPublicArticleBySlug(
    slug: string,
  ): Promise<{ payload: ArticleDetailPayload; cached: boolean }> {
    const normalizedSlug = slug.trim().toLowerCase();

    const cachedResult = await getOrSet<ArticleDetailPayload | null>(
      CACHE_KEYS.publicArticleDetail(normalizedSlug),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const allArticles = await loadAllPublishedArticles();
        const article = allArticles.find((item) => item.slug === normalizedSlug) ?? null;
        if (!article) return null;

        const relatedArticles = findRelatedArticles(article, allArticles, 3);
        const { previousArticle, nextArticle } = findAdjacentArticles(normalizedSlug, allArticles);

        return {
          article,
          relatedArticles,
          previousArticle,
          nextArticle,
        };
      },
      [
        CACHE_KEYS.publicSectionPrefix('articles'),
        CACHE_KEYS.publicArticleDetail(normalizedSlug),
      ],
    );

    if (!cachedResult.value) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        `Article "${normalizedSlug}" was not found.`,
        404,
      );
    }

    // Best-effort view increment in background when MongoDB is configured
    if (isDatabaseConfigured()) {
      void articlesRepository.incrementViews(normalizedSlug).catch((err) => {
        logger.warn('Failed to increment article views', { slug: normalizedSlug, error: err });
      });
    }

    return { payload: cachedResult.value, cached: cachedResult.cached };
  },

  /**
   * Lists all published article slugs for Next.js `generateStaticParams`.
   */
  async listPublishedSlugs(): Promise<string[]> {
    const allArticles = await loadAllPublishedArticles();
    return allArticles.map((article) => article.slug);
  },

  /**
   * Returns all published articles newest-first for the `/rss.xml` feed.
   */
  async getAllPublishedForRss(): Promise<ArticleData[]> {
    const cachedResult = await getOrSet<ArticleData[]>(
      CACHE_KEYS.publicArticles(undefined, undefined, undefined, 1, 100),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      loadAllPublishedArticles,
      [CACHE_KEYS.publicSectionPrefix('articles')],
    );
    return cachedResult.value;
  },
};
