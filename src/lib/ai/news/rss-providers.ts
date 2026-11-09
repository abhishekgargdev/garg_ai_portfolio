import {
  DEFAULT_NEWS_RSS_FEEDS,
  NEWS_CATEGORY_DEFINITIONS,
  NEWS_HTTP_TIMEOUT_MS,
  NEWS_SUMMARY_MAX_WORDS,
  type NewsCategory,
  type NewsSourceType,
} from '@/constants/news';
import {
  extractDomain,
  isDomainBlocked,
  isWithinAgeWindow,
  truncateWords,
} from '@/lib/ai/news/scoring';
import { assertSafePublicUrl, type DnsLookupLike, type FetchLike } from '@/lib/ai/news/ssrf';
import { generate } from '@/lib/ai/router';
import { parseRssOrAtomXml } from '@/lib/linkedin/sources/rss';
import { logger } from '@/lib/logger';
import { newsRssRankedArraySchema } from '@/lib/validators/news';
import type { TargetRecord } from '@/types/linkedin';
import type { ExtraRssFeed } from '@/types/news';

export interface RawFallbackNewsItem {
  sourceType: NewsSourceType;
  title: string;
  snippet: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string | null;
  companyId?: string | null;
  companyName?: string | null;
}

export interface EnrichedFallbackNewsItem {
  sourceType: NewsSourceType;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string | null;
  whyItMatters: string;
  postAngle: string;
  aiRelevanceHint?: number;
  companyId?: string | null;
  companyName?: string | null;
}

export interface RssFallbackDeps {
  fetchImpl?: FetchLike;
  dnsLookup?: DnsLookupLike;
  skipDns?: boolean;
  enrichWithAi?: (
    category: NewsCategory,
    rawItems: RawFallbackNewsItem[],
    keywords: string[],
  ) => Promise<EnrichedFallbackNewsItem[]>;
}

async function safeFetchText(
  url: string,
  deps?: { fetchImpl?: FetchLike; dnsLookup?: DnsLookupLike; skipDns?: boolean },
): Promise<string | null> {
  const check = await assertSafePublicUrl(url, {
    dnsLookup: deps?.dnsLookup,
    skipDns: deps?.skipDns,
  });
  if (!check.safe) return null;

  const fetchImpl = deps?.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NEWS_HTTP_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      headers: {
        'User-Agent': 'AbhishekGargPortfolioNewsBot/1.0',
        Accept: 'application/rss+xml,application/atom+xml,application/xml,application/json,text/xml',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGoogleNewsRss(
  query: string,
  sourceLabel: string,
  sourceType: NewsSourceType,
  deps?: RssFallbackDeps,
  companyMeta?: { companyId: string; companyName: string },
): Promise<RawFallbackNewsItem[]> {
  if (!query.trim()) return [];
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
  const xml = await safeFetchText(url, deps);
  if (!xml) return [];

  const parsed = parseRssOrAtomXml(xml, 8);
  return parsed
    .filter((item) => item.url.startsWith('https://') || item.url.startsWith('http://'))
    .map((item) => ({
      sourceType,
      title: item.title,
      snippet: item.summary || item.title,
      sourceName: sourceLabel,
      sourceUrl: item.url,
      publishedAt: item.publishedAt || null,
      companyId: companyMeta?.companyId ?? null,
      companyName: companyMeta?.companyName ?? null,
    }));
}

async function fetchConfiguredRssFeed(
  feedUrl: string,
  label: string,
  sourceType: NewsSourceType,
  deps?: RssFallbackDeps,
  companyMeta?: { companyId: string; companyName: string },
): Promise<RawFallbackNewsItem[]> {
  const xml = await safeFetchText(feedUrl, deps);
  if (!xml) return [];
  const parsed = parseRssOrAtomXml(xml, 6);
  return parsed
    .filter((item) => item.url.startsWith('https://') || item.url.startsWith('http://'))
    .map((item) => ({
      sourceType,
      title: item.title,
      snippet: item.summary || item.title,
      sourceName: label,
      sourceUrl: item.url,
      publishedAt: item.publishedAt || null,
      companyId: companyMeta?.companyId ?? null,
      companyName: companyMeta?.companyName ?? null,
    }));
}

async function fetchHackerNewsItems(deps?: RssFallbackDeps): Promise<RawFallbackNewsItem[]> {
  const idsText = await safeFetchText(
    'https://hacker-news.firebaseio.com/v0/topstories.json',
    deps,
  );
  if (!idsText) return [];

  let ids: number[] = [];
  try {
    const parsed = JSON.parse(idsText) as unknown;
    if (Array.isArray(parsed)) {
      ids = parsed.filter((id): id is number => typeof id === 'number').slice(0, 10);
    }
  } catch {
    return [];
  }

  const stories = await Promise.all(
    ids.map(async (id) => {
      const body = await safeFetchText(
        `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        deps,
      );
      if (!body) return null;
      try {
        const story = JSON.parse(body) as {
          title?: string;
          url?: string;
          time?: number;
          score?: number;
        };
        if (!story.title || !story.url || !story.url.startsWith('http')) {
          return null;
        }
        return {
          sourceType: 'hn' as const,
          title: story.title,
          snippet: `${story.title} (Hacker News discussion, ${story.score ?? 0} points)`,
          sourceName: 'Hacker News',
          sourceUrl: story.url,
          publishedAt: story.time ? new Date(story.time * 1000).toISOString() : null,
        };
      } catch {
        return null;
      }
    }),
  );

  return stories.filter((item): item is NonNullable<typeof item> => item !== null);
}

async function fetchDevToItems(tag: string, deps?: RssFallbackDeps): Promise<RawFallbackNewsItem[]> {
  const url = `https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&top=3&per_page=6`;
  const text = await safeFetchText(url, deps);
  if (!text) return [];

  try {
    const rows = JSON.parse(text) as Array<{
      title?: string;
      description?: string;
      url?: string;
      published_timestamp?: string;
      user?: { name?: string };
    }>;
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r) => r.title && r.url && r.url.startsWith('http'))
      .map((r) => ({
        sourceType: 'devto' as const,
        title: String(r.title),
        snippet: r.description || String(r.title),
        sourceName: r.user?.name ? `DEV Community · ${r.user.name}` : 'DEV Community',
        sourceUrl: String(r.url),
        publishedAt: r.published_timestamp || null,
      }));
  } catch {
    return [];
  }
}

function buildDeterministicEnrichment(
  category: NewsCategory,
  rawItems: RawFallbackNewsItem[],
): EnrichedFallbackNewsItem[] {
  const def = NEWS_CATEGORY_DEFINITIONS[category];
  return rawItems.map((item) => ({
    sourceType: item.sourceType,
    title: item.title,
    summary: truncateWords(item.snippet || item.title, NEWS_SUMMARY_MAX_WORDS),
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    publishedAt: item.publishedAt,
    whyItMatters: `Relevant to ${def.shortLabel} architecture and production engineering workflows.`,
    postAngle: `Share a practical Senior AI & Full Stack engineering takeaway from "${item.title.slice(0, 90)}" with the original source linked.`,
    companyId: item.companyId ?? null,
    companyName: item.companyName ?? null,
  }));
}

async function defaultEnrichWithAi(
  category: NewsCategory,
  rawItems: RawFallbackNewsItem[],
  keywords: string[],
): Promise<EnrichedFallbackNewsItem[]> {
  if (rawItems.length === 0) return [];
  const def = NEWS_CATEGORY_DEFINITIONS[category];
  const capped = rawItems.slice(0, 12);

  const numberedInput = capped
    .map(
      (item, idx) =>
        `[${idx}] Title: ${item.title}\nSource: ${item.sourceName}\nURL: ${item.sourceUrl}\nSnippet: ${item.snippet.slice(0, 320)}`,
    )
    .join('\n\n');

  const prompt = [
    `Category: ${def.label}. Focus skills/keywords: ${keywords.slice(0, 12).join(', ')}.`,
    'You are given REAL fetched RSS/API news items below. Do NOT invent any new facts, dates, or URLs, and do NOT modify the URLs.',
    'For each relevant item, return a JSON array of objects:',
    '{ "index": number, "summary": string (<= 60 words based ONLY on the title/snippet), "whyItMatters": string (1 sentence for a Senior AI & Full Stack Engineer), "postAngle": string (1 sentence LinkedIn commentary angle), "relevanceScore": number (0 to 100) }.',
    'Omit duplicate or off-topic items.',
    '',
    numberedInput,
  ].join('\n');

  try {
    const aiResult = await generate({
      task: 'content-suggest',
      system:
        'You rank and summarize already-fetched engineering news strictly from supplied snippets. Never add outside facts or alter URLs.',
      prompt,
      json: newsRssRankedArraySchema,
      temperature: 0.2,
    });

    const ranked = aiResult.data ?? [];
    if (ranked.length === 0) {
      return buildDeterministicEnrichment(category, capped);
    }

    const enriched: EnrichedFallbackNewsItem[] = [];
    const usedIndexes = new Set<number>();
    for (const row of ranked) {
      if (row.index < 0 || row.index >= capped.length || usedIndexes.has(row.index)) {
        continue;
      }
      usedIndexes.add(row.index);
      const original = capped[row.index];
      enriched.push({
        sourceType: original.sourceType,
        title: original.title,
        summary: truncateWords(row.summary, NEWS_SUMMARY_MAX_WORDS),
        sourceName: original.sourceName,
        sourceUrl: original.sourceUrl,
        publishedAt: original.publishedAt,
        whyItMatters: row.whyItMatters,
        postAngle: row.postAngle,
        aiRelevanceHint: row.relevanceScore,
        companyId: original.companyId ?? null,
        companyName: original.companyName ?? null,
      });
    }

    return enriched.length > 0 ? enriched : buildDeterministicEnrichment(category, capped);
  } catch (err) {
    logger.warn('Layer 2 AI enrichment unavailable, using deterministic RSS summarization', {
      category,
      error: err instanceof Error ? err.message : String(err),
    });
    return buildDeterministicEnrichment(category, capped);
  }
}

/**
 * Layer 2 Free Fallback + Companion Provider: fetches real stories from Google News RSS,
 * Hacker News, dev.to, default/extra RSS feeds, and target company feeds with zero paid keys,
 * filters by age and blocklist, then uses the AI router strictly to score & summarize.
 */
export async function fetchLayer2RssAndFreeNews(params: {
  category: NewsCategory;
  maxAgeDays: number;
  keywords: string[];
  blockedDomains: string[];
  extraRssFeeds: ExtraRssFeed[];
  targets: TargetRecord[];
  now?: Date;
  deps?: RssFallbackDeps;
}): Promise<{ items: EnrichedFallbackNewsItem[]; providerLabel: string }> {
  const { category, maxAgeDays, keywords, blockedDomains, extraRssFeeds, targets, deps } = params;
  const now = params.now ?? new Date();
  const def = NEWS_CATEGORY_DEFINITIONS[category];
  const tasks: Array<Promise<RawFallbackNewsItem[]>> = [];

  if (category === 'target-companies') {
    for (const target of targets.slice(0, 6)) {
      const meta = { companyId: target.id, companyName: target.company };
      tasks.push(
        fetchGoogleNewsRss(
          `"${target.company}" (engineering OR AI OR product OR funding OR launch)`,
          `${target.company} · Google News`,
          'company',
          deps,
          meta,
        ),
      );
      for (const feedUrl of target.rssFeeds.slice(0, 2)) {
        tasks.push(
          fetchConfiguredRssFeed(feedUrl, `${target.company} Blog`, 'company', deps, meta),
        );
      }
    }
  } else {
    if (def.googleNewsQuery) {
      tasks.push(
        fetchGoogleNewsRss(def.googleNewsQuery, `Google News · ${def.shortLabel}`, 'rss', deps),
      );
    }

    for (const feed of DEFAULT_NEWS_RSS_FEEDS.filter((f) => f.category === category)) {
      tasks.push(fetchConfiguredRssFeed(feed.url, feed.label, 'rss', deps));
    }

    for (const extra of extraRssFeeds.filter((f) => f.category === category)) {
      tasks.push(fetchConfiguredRssFeed(extra.url, extra.label, 'rss', deps));
    }

    if (category === 'tech-ai' || category === 'top-news') {
      tasks.push(fetchHackerNewsItems(deps));
    }
    if (category === 'web-js') {
      tasks.push(fetchDevToItems('nextjs', deps));
      tasks.push(fetchDevToItems('typescript', deps));
    }
    if (category === 'cloud-devops') {
      tasks.push(fetchDevToItems('devops', deps));
    }
  }

  const settled = await Promise.allSettled(tasks);
  const rawItems: RawFallbackNewsItem[] = [];
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      rawItems.push(...outcome.value);
    }
  }

  // Filter strictly by valid http(s) URL, blocked domains, and age window
  const filtered = rawItems.filter((item) => {
    if (!item.sourceUrl.startsWith('https://') && !item.sourceUrl.startsWith('http://')) {
      return false;
    }
    const domain = extractDomain(item.sourceUrl);
    if (isDomainBlocked(domain, blockedDomains)) {
      return false;
    }
    return isWithinAgeWindow(item.publishedAt, maxAgeDays, now, false);
  });

  if (filtered.length === 0) {
    return { items: [], providerLabel: 'rss-free' };
  }

  const enrichFn = deps?.enrichWithAi ?? defaultEnrichWithAi;
  const enriched = await enrichFn(category, filtered, keywords);

  return {
    items: enriched,
    providerLabel: category === 'target-companies' ? 'rss-company-feeds' : 'rss-free+ai-rank',
  };
}
