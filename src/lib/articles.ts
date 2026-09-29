import {
  ARTICLES_DEFAULT_PAGE_SIZE,
  ARTICLE_WORDS_PER_MINUTE,
  type ArticleTocHeading,
} from '@/constants/articles';
import { PUBLIC_ROUTES } from '@/constants/routes';
import type {
  ArticleData,
  ArticleNavLink,
  ArticlesListQuery,
  PaginatedArticlesResult,
} from '@/types/articles';

/**
 * Generates a URL-safe lowercase slug from an article title.
 */
export function slugifyArticleTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/**
 * Generates a stable anchor ID for a markdown heading so TOC links match rendered DOM ids.
 */
export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 96);
}

/**
 * Computes estimated reading time in minutes from Markdown content (minimum 1 minute).
 */
export function calculateReadingTime(markdown: string): number {
  const plainText = markdown
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z0-9_-]*/g, ' '))
    .replace(/`[^`]*`/g, ' code ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~|-]+/g, ' ')
    .trim();

  if (!plainText) return 1;
  const wordCount = plainText.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / ARTICLE_WORDS_PER_MINUTE));
}

/**
 * Extracts level-2 and level-3 Markdown headings (ignoring headings inside fenced code blocks)
 * with deduplicated anchor IDs for the sticky Table of Contents.
 */
export function extractArticleHeadings(markdown: string): ArticleTocHeading[] {
  const lines = markdown.split(/\r?\n/);
  const headings: ArticleTocHeading[] = [];
  const seenCounts = new Map<string, number>();
  let inCodeFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const match = /^(#{2,3})\s+(.+?)\s*#*$/.exec(trimmed);
    if (!match) continue;

    const level = match[1].length as 2 | 3;
    const rawText = match[2]
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[`*_~]/g, '')
      .trim();

    if (!rawText) continue;

    const baseId = slugifyHeading(rawText) || `section-${headings.length + 1}`;
    const count = seenCounts.get(baseId) ?? 0;
    seenCounts.set(baseId, count + 1);
    const id = count === 0 ? baseId : `${baseId}-${count + 1}`;

    headings.push({ id, text: rawText, level });
  }

  return headings;
}

/**
 * Sorts published articles newest first by `publishedAt`.
 */
export function sortArticlesByDateDesc(articles: ArticleData[]): ArticleData[] {
  return [...articles].sort((a, b) => {
    const timeA = Date.parse(a.publishedAt) || 0;
    const timeB = Date.parse(b.publishedAt) || 0;
    return timeB - timeA;
  });
}

/**
 * Filters, searches, and paginates articles while returning complete tag/category facets
 * derived from the full published catalog.
 */
export function queryArticles(
  allArticles: ArticleData[],
  query: Partial<ArticlesListQuery> = {},
): PaginatedArticlesResult {
  const sorted = sortArticlesByDateDesc(allArticles);

  const tagSet = new Set<string>();
  const categorySet = new Set<string>();
  for (const article of sorted) {
    if (article.category) categorySet.add(article.category);
    for (const tag of article.tags) {
      if (tag.trim()) tagSet.add(tag.trim());
    }
  }

  const normalizedQ = query.q?.trim().toLowerCase() ?? '';
  const normalizedTag = query.tag?.trim().toLowerCase() ?? '';
  const normalizedCategory = query.category?.trim().toLowerCase() ?? '';

  const filtered = sorted.filter((article) => {
    if (normalizedTag) {
      const hasTag = article.tags.some((t) => t.toLowerCase() === normalizedTag);
      if (!hasTag) return false;
    }

    if (normalizedCategory) {
      if (article.category.toLowerCase() !== normalizedCategory) return false;
    }

    if (normalizedQ) {
      const haystack = [
        article.title,
        article.excerpt,
        article.category,
        ...article.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQ)) return false;
    }

    return true;
  });

  const limit = Math.max(1, query.limit ?? ARTICLES_DEFAULT_PAGE_SIZE);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
  const startIndex = (page - 1) * limit;
  const items = filtered.slice(startIndex, startIndex + limit);

  return {
    items,
    facets: {
      tags: Array.from(tagSet).sort((a, b) => a.localeCompare(b)),
      categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
    },
    page,
    limit,
    total,
    totalPages,
  };
}

/**
 * Resolves explicit related article slugs first, then supplements with highest tag/category overlap.
 */
export function findRelatedArticles(
  current: ArticleData,
  allArticles: ArticleData[],
  limit = 3,
): ArticleData[] {
  const candidates = allArticles.filter((item) => item.slug !== current.slug);
  const chosen: ArticleData[] = [];
  const chosenSlugs = new Set<string>();

  for (const explicitSlug of current.relatedArticles) {
    const found = candidates.find(
      (item) => item.slug === explicitSlug || item.id === explicitSlug,
    );
    if (found && !chosenSlugs.has(found.slug)) {
      chosen.push(found);
      chosenSlugs.add(found.slug);
      if (chosen.length >= limit) return chosen;
    }
  }

  const currentTags = new Set(current.tags.map((t) => t.toLowerCase()));
  const scored = candidates
    .filter((item) => !chosenSlugs.has(item.slug))
    .map((item) => {
      let score = item.category === current.category ? 2 : 0;
      for (const tag of item.tags) {
        if (currentTags.has(tag.toLowerCase())) score += 2;
      }
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || Date.parse(b.item.publishedAt) - Date.parse(a.item.publishedAt));

  for (const entry of scored) {
    chosen.push(entry.item);
    if (chosen.length >= limit) break;
  }

  return chosen;
}

/**
 * Returns the previous (older) and next (newer) published articles in reverse-chronological order.
 */
export function findAdjacentArticles(
  slug: string,
  allArticles: ArticleData[],
): { previousArticle: ArticleNavLink | null; nextArticle: ArticleNavLink | null } {
  const sorted = sortArticlesByDateDesc(allArticles);
  const index = sorted.findIndex((item) => item.slug === slug);
  if (index === -1) {
    return { previousArticle: null, nextArticle: null };
  }

  const toNav = (item: ArticleData): ArticleNavLink => ({
    slug: item.slug,
    title: item.title,
    category: item.category,
    publishedAt: item.publishedAt,
  });

  // In newest-first order: index - 1 is newer (next), index + 1 is older (previous).
  const nextArticle = index > 0 ? toNav(sorted[index - 1]) : null;
  const previousArticle = index < sorted.length - 1 ? toNav(sorted[index + 1]) : null;
  return { previousArticle, nextArticle };
}

/**
 * Formats an ISO date string for display in article cards and headers (e.g. "Oct 14, 2025").
 */
export function formatArticleDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Builds Schema.org Article JSON-LD structured data for SEO rich results.
 */
export function buildArticleJsonLd(
  article: ArticleData,
  siteUrl: string,
  authorName = 'Abhishek Garg',
): Record<string, unknown> {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const articleUrl = `${cleanSiteUrl}${PUBLIC_ROUTES.ARTICLE_DETAIL(article.slug)}`;
  const rawImage = article.seo.ogImage || article.coverImage;
  const imageUrl = rawImage
    ? rawImage.startsWith('http')
      ? rawImage
      : `${cleanSiteUrl}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`
    : `${cleanSiteUrl}/opengraph-image`;

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.seo.title || article.title,
    description: article.seo.description || article.excerpt,
    image: [imageUrl],
    datePublished: article.publishedAt,
    dateModified: article.publishedAt,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
    author: {
      '@type': 'Person',
      name: authorName,
      url: cleanSiteUrl,
    },
    publisher: {
      '@type': 'Person',
      name: authorName,
      url: cleanSiteUrl,
    },
    articleSection: article.category,
    keywords: article.tags.join(', '),
    timeRequired: `PT${article.readingTime}M`,
  };
}

/**
 * Escapes XML special characters so RSS 2.0 feeds stay strictly well-formed.
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a valid RSS 2.0 XML document for all published articles.
 */
export function buildRssXml(
  articles: ArticleData[],
  siteUrl: string,
  siteTitle = 'Abhishek Garg — Technical Articles',
  siteDescription = 'Engineering deep dives on AI & LLM systems, Next.js, TypeScript, Node.js, and MongoDB.',
): string {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const sorted = sortArticlesByDateDesc(articles);
  const lastBuildDate = sorted[0]?.publishedAt
    ? new Date(sorted[0].publishedAt).toUTCString()
    : new Date().toUTCString();

  const itemsXml = sorted
    .map((article) => {
      const link = `${cleanSiteUrl}${PUBLIC_ROUTES.ARTICLE_DETAIL(article.slug)}`;
      const pubDate = Number.isNaN(Date.parse(article.publishedAt))
        ? new Date().toUTCString()
        : new Date(article.publishedAt).toUTCString();
      const categories = [article.category, ...article.tags]
        .filter(Boolean)
        .map((cat) => `      <category>${escapeXml(cat)}</category>`)
        .join('\n');

      return [
        '    <item>',
        `      <title>${escapeXml(article.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <description>${escapeXml(article.excerpt)}</description>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        categories,
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(siteTitle)}</title>`,
    `    <link>${escapeXml(`${cleanSiteUrl}${PUBLIC_ROUTES.ARTICLES}`)}</link>`,
    `    <description>${escapeXml(siteDescription)}</description>`,
    '    <language>en-us</language>',
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(`${cleanSiteUrl}${PUBLIC_ROUTES.RSS}`)}" rel="self" type="application/rss+xml" />`,
    itemsXml,
    '  </channel>',
    '</rss>',
  ].join('\n');
}
