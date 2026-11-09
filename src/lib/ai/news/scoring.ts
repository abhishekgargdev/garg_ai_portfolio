import crypto from 'node:crypto';
import {
  NEWS_NEAR_DUPLICATE_THRESHOLD,
  NEWS_SUMMARY_MAX_WORDS,
  TRUSTED_NEWS_DOMAINS,
} from '@/constants/news';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'over',
  'under',
  'about',
  'after',
  'before',
  'how',
  'why',
  'what',
  'when',
  'where',
  'who',
  'will',
  'can',
  'now',
  'new',
  'more',
  'its',
  'are',
  'was',
  'were',
  'has',
  'have',
  'had',
  'but',
  'not',
  'you',
  'your',
  'our',
  'out',
  'all',
  'via',
  'per',
  'says',
  'news',
  'blog',
  'post',
  'article',
  'report',
]);

const TRACKING_QUERY_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'source',
  'mc_cid',
  'mc_eid',
];

/**
 * Normalizes a URL by removing tracking query params, fragments, and trailing slashes,
 * then computes a deterministic SHA-256 hash for cross-provider deduplication.
 */
export function computeUrlHash(rawUrl: string): string {
  let normalized = rawUrl.trim();
  try {
    const parsed = new URL(normalized);
    parsed.hash = '';
    for (const key of TRACKING_QUERY_PARAMS) {
      parsed.searchParams.delete(key);
    }
    parsed.hostname = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    parsed.pathname = pathname;
    normalized = parsed.toString();
  } catch {
    normalized = rawUrl.trim().toLowerCase();
  }
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export function isDomainBlocked(domain: string, blockedDomains: readonly string[]): boolean {
  const clean = domain.trim().toLowerCase().replace(/^www\./, '');
  if (!clean) return false;
  return blockedDomains.some((blocked) => {
    const target = blocked.trim().toLowerCase().replace(/^www\./, '');
    if (!target) return false;
    return clean === target || clean.endsWith(`.${target}`);
  });
}

export function isTrustedDomain(domain: string): boolean {
  const clean = domain.trim().toLowerCase().replace(/^www\./, '');
  if (!clean) return false;
  return TRUSTED_NEWS_DOMAINS.some((trusted) => clean === trusted || clean.endsWith(`.${trusted}`));
}

/**
 * Extracts normalized meaningful tokens (excluding stopwords and tiny words) from a title.
 */
export function tokenizeTitle(text: string): string[] {
  const rawTokens = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9+.#-]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  return Array.from(new Set(rawTokens));
}

/**
 * Computes Jaccard similarity in [0, 1] between two titles using meaningful tokens.
 */
export function computeTitleSimilarity(titleA: string, titleB: string): number {
  const tokensA = tokenizeTitle(titleA);
  const tokensB = tokenizeTitle(titleB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap += 1;
  }

  const union = setA.size + setB.size - overlap;
  if (union === 0) return 0;
  return overlap / union;
}

/**
 * Returns true if the fetched HTML page title shares enough meaningful words with the
 * claimed news item title to confirm the link points to the same story.
 */
export function hasMeaningfulTitleOverlap(itemTitle: string, pageTitle: string): boolean {
  if (!itemTitle.trim() || !pageTitle.trim()) return false;
  const itemTokens = tokenizeTitle(itemTitle);
  const pageTokens = new Set(tokenizeTitle(pageTitle));
  if (itemTokens.length === 0 || pageTokens.size === 0) return false;

  let shared = 0;
  for (const token of itemTokens) {
    if (pageTokens.has(token)) {
      shared += 1;
    }
  }

  if (itemTokens.length <= 2) {
    return shared >= 1;
  }
  const coverage = shared / itemTokens.length;
  return shared >= 2 || coverage >= 0.35;
}

/**
 * Checks whether an ISO date falls within the allowed recency window.
 * Unknown/null dates are rejected when strictFreshness is enabled, or accepted only when allowed.
 */
export function isWithinAgeWindow(
  publishedAt: string | null | undefined,
  maxAgeDays: number,
  now: Date = new Date(),
  allowMissingDate = false,
): boolean {
  if (!publishedAt) {
    return allowMissingDate;
  }
  const ts = Date.parse(publishedAt);
  if (Number.isNaN(ts) || ts <= 0) {
    return allowMissingDate;
  }
  const ageMs = now.getTime() - ts;
  const maxAgeMs = maxAgeDays * 86_400_000;
  // Allow slight timezone drift (+36h future) while rejecting stale articles
  return ageMs <= maxAgeMs && ageMs >= -36 * 3_600_000;
}

export function truncateWords(text: string, maxWords = NEWS_SUMMARY_MAX_WORDS): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return `${words.slice(0, maxWords).join(' ').replace(/[.,;:!?-]+$/, '')}…`;
}

export interface ScoreNewsInput {
  title: string;
  summary: string;
  whyItMatters: string;
  domain: string;
  publishedAt: string | null;
  verified: boolean;
  maxAgeDays: number;
  skillKeywords: readonly string[];
  targetCompanyNames: readonly string[];
  targetRoles: readonly string[];
  userKeywords: readonly string[];
  aiRelevanceHint?: number;
  now?: Date;
}

/**
 * Computes a deterministic 0–100 editorial priority score combining skill/role relevance,
 * freshness, source trust, and verification status.
 */
export function scoreNewsItem(input: ScoreNewsInput): number {
  const haystack = `${input.title} ${input.summary} ${input.whyItMatters}`.toLowerCase();
  const now = input.now ?? new Date();

  // 1. Relevance to skills, keywords, and target roles/companies (up to 45 points)
  const keywords = Array.from(
    new Set(
      [
        ...input.skillKeywords,
        ...input.targetCompanyNames,
        ...input.targetRoles,
        ...input.userKeywords,
      ]
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length >= 2),
    ),
  );

  let keywordHits = 0;
  for (const kw of keywords) {
    if (haystack.includes(kw)) {
      keywordHits += 1;
    }
  }
  const keywordScore = Math.min(35, keywordHits * 7);
  const aiBoost =
    typeof input.aiRelevanceHint === 'number'
      ? Math.round((Math.min(100, Math.max(0, input.aiRelevanceHint)) / 100) * 15)
      : 8;
  const relevancePoints = Math.min(45, keywordScore + aiBoost);

  // 2. Freshness (up to 25 points)
  let freshnessPoints = 10;
  if (input.publishedAt) {
    const ts = Date.parse(input.publishedAt);
    if (!Number.isNaN(ts)) {
      const ageHours = Math.max(0, (now.getTime() - ts) / 3_600_000);
      const maxHours = Math.max(24, input.maxAgeDays * 24);
      const ratio = Math.max(0, 1 - ageHours / maxHours);
      freshnessPoints = Math.round(5 + ratio * 20);
    }
  }

  // 3. Source trust (up to 15 points)
  const trustPoints = isTrustedDomain(input.domain) ? 15 : 8;

  // 4. Verification bonus (15 points when live page title matches, 0 when unverified)
  const verifiedPoints = input.verified ? 15 : 0;

  return Math.min(100, Math.max(1, relevancePoints + freshnessPoints + trustPoints + verifiedPoints));
}

/**
 * Deduplicates news items by URL hash and near-duplicate title similarity,
 * keeping the higher-scoring or verified item when duplicates collide.
 */
export function deduplicateNewsItems<
  T extends { urlHash: string; title: string; score: number; verified: boolean },
>(items: T[], threshold = NEWS_NEAR_DUPLICATE_THRESHOLD): T[] {
  const sorted = [...items].sort((a, b) => {
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return b.score - a.score;
  });

  const seenHashes = new Set<string>();
  const kept: T[] = [];

  for (const item of sorted) {
    if (seenHashes.has(item.urlHash)) {
      continue;
    }

    const isNearDup = kept.some(
      (existing) => computeTitleSimilarity(existing.title, item.title) >= threshold,
    );
    if (isNearDup) {
      continue;
    }

    seenHashes.add(item.urlHash);
    kept.push(item);
  }

  return kept;
}
