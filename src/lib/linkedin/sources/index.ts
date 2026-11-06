import { getPublicSiteUrl } from '@/config/env';
import {
  LINKEDIN_IDEAS_CACHE_TTL_SECONDS,
  LINKEDIN_REDIS_KEYS,
} from '@/constants/linkedin';
import { sha256Hex } from '@/lib/crypto';
import { getRedis } from '@/lib/redis';
import { fetchUpcomingCelebrations } from '@/lib/linkedin/sources/celebrations';
import {
  fetchTargetCompanyNewsIdeas,
  fetchTopNewsIdeas,
  fetchTrendingTechNewsIdeas,
  type RawContentIdea,
} from '@/lib/linkedin/sources/news-engine';
import type { ArticleRecord, TargetRecord, UpcomingCelebrationRecord } from '@/types/linkedin';

export interface DeduplicatedContentIdea extends RawContentIdea {
  urlHash: string;
}

/**
 * Normalizes a URL and computes a deterministic SHA-256 deduplication hash.
 */
export function computeIdeaUrlHash(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = '';
    const cleanParams = new URLSearchParams();
    for (const [key, val] of parsed.searchParams.entries()) {
      if (!key.toLowerCase().startsWith('utm_')) {
        cleanParams.set(key, val);
      }
    }
    parsed.search = cleanParams.toString();
    return sha256Hex(parsed.toString().replace(/\/+$/, ''));
  } catch {
    return sha256Hex(rawUrl);
  }
}

/**
 * Deduplicates content ideas by canonical URL hash, retaining the highest-scored entry.
 */
export function deduplicateContentIdeas(ideas: RawContentIdea[]): DeduplicatedContentIdea[] {
  const map = new Map<string, DeduplicatedContentIdea>();
  for (const idea of ideas) {
    const urlHash = computeIdeaUrlHash(idea.url);
    const existing = map.get(urlHash);
    if (!existing || idea.score > existing.score) {
      map.set(urlHash, { ...idea, urlHash });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.score - a.score);
}

/**
 * Source (e): Converts published portfolio articles and milestones into shareable LinkedIn ideas.
 */
export function buildOwnActivityIdeas(articles: ArticleRecord[]): RawContentIdea[] {
  const siteUrl = getPublicSiteUrl();
  return articles
    .filter((art) => art.status === 'published')
    .slice(0, 5)
    .map((art) => ({
      sourceType: 'own-activity',
      sourceLabel: 'Portfolio Article',
      title: `Published Article: ${art.title}`,
      url: `${siteUrl}/articles/${art.slug}`,
      summary: art.excerpt,
      publishedAt: art.publishedAt || art.updatedAt,
      score: 89,
    }));
}

export interface HarvestAllSourcesResult {
  ideas: DeduplicatedContentIdea[];
  celebrations: UpcomingCelebrationRecord[];
  sourceCounts: Record<string, number>;
}

/**
 * Orchestrates all 5 content sources, deduplicates by URL hash, and caches metadata in Upstash Redis.
 */
export async function harvestAllContentSources(
  targets: TargetRecord[],
  articles: ArticleRecord[],
): Promise<HarvestAllSourcesResult> {
  const [topNews, techNews, celebrations, companyNewsBatches] = await Promise.all([
    fetchTopNewsIdeas(),
    fetchTrendingTechNewsIdeas(),
    fetchUpcomingCelebrations(14),
    Promise.all(targets.slice(0, 5).map((target) => fetchTargetCompanyNewsIdeas(target))),
  ]);

  const celebrationIdeas: RawContentIdea[] = celebrations.map((day) => ({
    sourceType: 'celebration',
    sourceLabel: `Celebrations (${day.source})`,
    title: `${day.title} — ${day.date}`,
    url: `https://calendar.abhishekgarg.dev/celebration/${encodeURIComponent(day.id)}/${day.date}`,
    summary: `${day.summary} (${day.daysAway === 0 ? 'Today' : `In ${day.daysAway} day${day.daysAway === 1 ? '' : 's'}`}).`,
    publishedAt: new Date(`${day.date}T00:00:00Z`).toISOString(),
    score: day.daysAway <= 3 ? 91 : 80,
  }));

  const ownActivityIdeas = buildOwnActivityIdeas(articles);
  const companyNews = companyNewsBatches.flat();

  const deduplicated = deduplicateContentIdeas([
    ...topNews,
    ...techNews,
    ...celebrationIdeas,
    ...companyNews,
    ...ownActivityIdeas,
  ]);

  const sourceCounts = {
    'top-news': topNews.length,
    'tech-news': techNews.length,
    celebration: celebrationIdeas.length,
    'target-company': companyNews.length,
    'own-activity': ownActivityIdeas.length,
  };

  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(
        LINKEDIN_REDIS_KEYS.LAST_SYNC,
        JSON.stringify({ syncedAt: new Date().toISOString(), total: deduplicated.length, sourceCounts }),
        { ex: LINKEDIN_IDEAS_CACHE_TTL_SECONDS },
      );
    } catch {
      // Cache write failure should not interrupt idea ingestion
    }
  }

  return {
    ideas: deduplicated,
    celebrations,
    sourceCounts,
  };
}
