import { DEFAULT_TECH_RSS_FEEDS } from '@/constants/linkedin';
import { generateGroundedSearch } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { fetchRssFeed } from '@/lib/linkedin/sources/rss';
import type { ContentIdeaSourceType } from '@/constants/linkedin';
import type { TargetRecord } from '@/types/linkedin';

export interface RawContentIdea {
  sourceType: ContentIdeaSourceType;
  sourceLabel: string;
  title: string;
  url: string;
  summary: string;
  publishedAt: string;
  score: number;
  companyId?: string | null;
  companyName?: string | null;
}

/**
 * Parses bullet lines returned by grounded Gemini Search and pairs them with verified grounding URLs.
 */
function parseGroundedBullets(
  text: string,
  sources: Array<{ title: string; url: string }>,
  defaults: {
    sourceType: ContentIdeaSourceType;
    sourceLabel: string;
    baseScore: number;
    companyId?: string | null;
    companyName?: string | null;
  },
): RawContentIdea[] {
  const ideas: RawContentIdea[] = [];
  const lines = text
    .split('\n')
    .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((line) => line.length > 20);

  const nowIso = new Date().toISOString();

  sources.slice(0, 6).forEach((src, index) => {
    const matchedLine = lines[index] || src.title;
    const colonIdx = matchedLine.indexOf(':');
    const title =
      colonIdx > 12 && colonIdx < 120
        ? matchedLine.slice(0, colonIdx).replace(/\*\*/g, '').trim()
        : src.title.slice(0, 180);
    const summary =
      colonIdx > 12 && colonIdx < 120
        ? matchedLine.slice(colonIdx + 1).replace(/\*\*/g, '').trim()
        : matchedLine.replace(/\*\*/g, '').trim();

    ideas.push({
      sourceType: defaults.sourceType,
      sourceLabel: defaults.sourceLabel,
      title: title || src.title,
      url: src.url,
      summary: summary.slice(0, 420),
      publishedAt: nowIso,
      score: Math.max(60, defaults.baseScore - index * 3),
      companyId: defaults.companyId ?? null,
      companyName: defaults.companyName ?? null,
    });
  });

  return ideas;
}

/**
 * Source (a): Top news today via grounded Gemini Search first, with free RSS fallback (no paid news API).
 */
export async function fetchTopNewsIdeas(): Promise<RawContentIdea[]> {
  try {
    const grounded = await generateGroundedSearch(
      'List the top 5 software engineering, AI, TypeScript, cloud, or developer tooling news stories from today. Format each item on a single bullet line as: Headline: 1-sentence factual takeaway.',
      'You are an AI News Engine curating verifiable tech news for a Senior AI & Full Stack Engineer. Cite only facts grounded in search results.',
    );

    const parsed = parseGroundedBullets(grounded.text, grounded.sources, {
      sourceType: 'top-news',
      sourceLabel: 'AI News Engine (Gemini Search)',
      baseScore: 94,
    });
    if (parsed.length > 0) return parsed;
  } catch (err) {
    logger.warn('Grounded Gemini Search unavailable for top news; falling back to free RSS', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Free RSS fallback when Gemini Search is unavailable
  const fallbackItems: RawContentIdea[] = [];
  for (const feed of DEFAULT_TECH_RSS_FEEDS) {
    const entries = await fetchRssFeed(feed.url, 3);
    for (const entry of entries) {
      fallbackItems.push({
        sourceType: 'top-news',
        sourceLabel: `${feed.label} RSS (Fallback)`,
        title: entry.title,
        url: entry.url,
        summary: entry.summary,
        publishedAt: entry.publishedAt,
        score: 82,
      });
    }
  }
  return fallbackItems;
}

/**
 * Source (b): Trending tech news from Hacker News API, dev.to API, and TechCrunch/The Verge RSS.
 */
export async function fetchTrendingTechNewsIdeas(): Promise<RawContentIdea[]> {
  const ideas: RawContentIdea[] = [];

  const [hnResult, devtoResult, rssResults] = await Promise.allSettled([
    (async () => {
      const topRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
        cache: 'no-store',
      });
      if (!topRes.ok) return [];
      const ids = ((await topRes.json()) as number[]).slice(0, 6);
      const stories = await Promise.all(
        ids.map(async (storyId) => {
          const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${storyId}.json`, {
            cache: 'no-store',
          });
          if (!r.ok) return null;
          return (await r.json()) as {
            id?: number;
            title?: string;
            url?: string;
            score?: number;
            time?: number;
          };
        }),
      );
      return stories
        .filter((s): s is NonNullable<typeof s> => Boolean(s?.title))
        .map<RawContentIdea>((story) => ({
          sourceType: 'tech-news',
          sourceLabel: 'Hacker News',
          title: story.title ?? 'HN Story',
          url: story.url || `https://news.ycombinator.com/item?id=${story.id}`,
          summary: `Trending on Hacker News with ${story.score ?? 0} points.`,
          publishedAt: story.time
            ? new Date(story.time * 1000).toISOString()
            : new Date().toISOString(),
          score: Math.min(95, 70 + Math.floor((story.score ?? 0) / 25)),
        }));
    })(),
    (async () => {
      const res = await fetch('https://dev.to/api/articles?top=2&per_page=5', {
        cache: 'no-store',
      });
      if (!res.ok) return [];
      const articles = (await res.json()) as Array<{
        title?: string;
        url?: string;
        description?: string;
        published_at?: string;
        positive_reactions_count?: number;
      }>;
      return articles
        .filter((a) => Boolean(a.title && a.url))
        .map<RawContentIdea>((article) => ({
          sourceType: 'tech-news',
          sourceLabel: 'dev.to',
          title: article.title ?? 'dev.to Article',
          url: article.url ?? 'https://dev.to',
          summary: article.description || 'Trending engineering article on dev.to.',
          publishedAt: article.published_at || new Date().toISOString(),
          score: Math.min(90, 68 + Math.floor((article.positive_reactions_count ?? 0) / 10)),
        }));
    })(),
    Promise.all(
      DEFAULT_TECH_RSS_FEEDS.map(async (feed) => {
        const items = await fetchRssFeed(feed.url, 3);
        return items.map<RawContentIdea>((item) => ({
          sourceType: 'tech-news',
          sourceLabel: feed.label,
          title: item.title,
          url: item.url,
          summary: item.summary,
          publishedAt: item.publishedAt,
          score: 78,
        }));
      }),
    ),
  ]);

  if (hnResult.status === 'fulfilled') ideas.push(...hnResult.value);
  if (devtoResult.status === 'fulfilled') ideas.push(...devtoResult.value);
  if (rssResults.status === 'fulfilled') {
    for (const batch of rssResults.value) {
      ideas.push(...batch);
    }
  }

  return ideas;
}

/**
 * Source (d): Target company news via grounded Gemini Search (hiring, funding, launches,
 * engineering blog) plus the company's configured RSS feeds.
 */
export async function fetchTargetCompanyNewsIdeas(
  target: TargetRecord,
): Promise<RawContentIdea[]> {
  const ideas: RawContentIdea[] = [];

  try {
    const grounded = await generateGroundedSearch(
      `Find the latest 3 recent news items about "${target.company}" covering engineering blog posts, product launches, funding, or engineering hiring. Format each item on a single bullet line as: Headline: 1-sentence factual summary.`,
      'Return only verifiable recent updates backed by live search results. Never fabricate dates, funding figures, or launches.',
    );

    ideas.push(
      ...parseGroundedBullets(grounded.text, grounded.sources, {
        sourceType: 'target-company',
        sourceLabel: `${target.company} (AI News Engine)`,
        baseScore: target.priority === 'high' ? 92 : 84,
        companyId: target.id,
        companyName: target.company,
      }),
    );
  } catch (err) {
    logger.warn('Grounded search skipped for target company; checking company RSS feeds', {
      company: target.company,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  for (const feedUrl of target.rssFeeds.slice(0, 3)) {
    const entries = await fetchRssFeed(feedUrl, 4);
    for (const entry of entries) {
      ideas.push({
        sourceType: 'target-company',
        sourceLabel: `${target.company} Blog RSS`,
        title: entry.title,
        url: entry.url,
        summary: entry.summary,
        publishedAt: entry.publishedAt,
        score: target.priority === 'high' ? 90 : 82,
        companyId: target.id,
        companyName: target.company,
      });
    }
  }

  return ideas;
}
