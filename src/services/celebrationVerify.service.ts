import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getEnv } from '@/config/env';
import { AI_COOLDOWN_MINUTES } from '@/constants/ai';
import {
  CELEBRATION_AUTHORITY_DOMAINS,
  CELEBRATION_DEFAULT_AUTHORITY,
  CELEBRATION_DEFAULT_TIMEZONE,
  CELEBRATION_REDIS_KEYS,
  CELEBRATION_VERIFY_DEFAULTS,
} from '@/constants/celebrations';
import { ERROR_CODES } from '@/constants/errors';
import { ADMIN_ROUTES } from '@/constants/routes';
import { generate } from '@/lib/ai';
import {
  acquireKey,
  getProviderKeys,
  markKeyCooldown,
  markKeyDead,
} from '@/lib/ai/keyPool';
import {
  assertSafePublicUrl,
  isSafePublicNewsUrlSync,
  type DnsLookupLike,
  type FetchLike,
} from '@/lib/ai/news/ssrf';
import { invalidateCalendarCache } from '@/lib/calendar/cache';
import {
  isCelebrationOccurrencePostable,
  resolveDeterministicDateForYear,
  resolveObservanceDates,
  shouldVerifyOccurrence,
} from '@/lib/celebrations/dates';
import { sanitizeErrorMessage } from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import {
  buildScheduledForIso,
  diffDateKeys,
  getTodayInTimezone,
} from '@/lib/linkedin/timezone';
import { logger } from '@/lib/logger';
import { getRedis } from '@/lib/redis';
import { DATE_KEY_REGEX } from '@/lib/validators/celebrations';
import { celebrationRepository } from '@/repositories/celebration.repository';
import { linkedinSchedulerRepository } from '@/repositories/linkedin-scheduler.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import type {
  CelebrationCronSummary,
  CelebrationDayCreateInput,
  CelebrationDayRecord,
  CelebrationDayUpdateInput,
  CelebrationImportInput,
  CelebrationListItem,
  CelebrationListQueryInput,
  CelebrationObservanceDate,
  CelebrationOccurrenceRecord,
  CelebrationOccurrenceStatus,
  CelebrationOverrideInput,
  CelebrationReviewItem,
  CelebrationVerificationOutcome,
  CelebrationVerificationSource,
  PublicCelebrationOccurrenceDto,
} from '@/types/celebrations';
import type { UpcomingCelebrationRecord } from '@/types/linkedin';

const groundedCelebrationResponseSchema = z.object({
  mainDate: z.string().regex(DATE_KEY_REGEX),
  observances: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        date: z.string().regex(DATE_KEY_REGEX),
      }),
    )
    .default([]),
  notes: z.string().max(1000).default(''),
  sources: z
    .array(
      z.object({
        url: z.string().url(),
        dateFound: z.string().regex(DATE_KEY_REGEX),
        snippet: z.string().max(300).default(''),
      }),
    )
    .default([]),
});

export type GroundedCelebrationResponse = z.infer<typeof groundedCelebrationResponseSchema>;

export interface GroundedCelebrationCaller {
  (params: {
    apiKey: string;
    modelName: string;
    prompt: string;
  }): Promise<{
    text: string;
    groundingChunks: Array<{ uri: string; title: string }>;
  }>;
}

export interface PageVerificationResult {
  confirmed: boolean;
  url: string;
  domain: string;
  titleSnippet: string;
  reason?: string;
}

export interface CelebrationConsensusResult {
  resolvedDate: string;
  status: CelebrationOccurrenceStatus;
  confidence: number;
  agreeingDomains: number;
  disagreeingDomains: number;
  regionalVariation: boolean;
  verifiedSources: CelebrationVerificationSource[];
  reason: string;
}

const MONTH_NAMES_LONG = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const MONTH_NAMES_SHORT = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

function extractCleanDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function isAuthorityDomain(domain: string): boolean {
  return CELEBRATION_AUTHORITY_DOMAINS.some(
    (auth) => domain === auth || domain.endsWith(`.${auth}`),
  );
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

/**
 * Builds the exact grounded search verification prompt required by the specification.
 */
export function buildCelebrationVerificationPrompt(
  day: Pick<CelebrationDayRecord, 'title' | 'variableInfo'>,
  year: number,
): string {
  const authority = day.variableInfo?.authority || CELEBRATION_DEFAULT_AUTHORITY;
  const hints = day.variableInfo?.searchHints ?? [];
  const akaClause = hints.length > 0 ? ` (also known as ${hints.join(', ')})` : '';

  return [
    `Find the exact date of ${day.title}${akaClause} in ${year} in India (reference: ${authority}).`,
    'Return JSON: { "mainDate": "YYYY-MM-DD", "observances": [{ "label": string, "date": "YYYY-MM-DD" }], "notes": string, "sources": [{ "url": string, "dateFound": "YYYY-MM-DD", "snippet": string }] }.',
    'Only include sources from your search results. If regional dates differ, list both in notes.',
    'Do NOT rely on memory; use your live search results only and return valid JSON with no markdown wrapper.',
  ].join('\n');
}

/**
 * Checks whether fetched page text contains both the claimed date (in common human/ISO forms)
 * and at least one keyword matching the celebration title or search hints.
 */
export function pageTextConfirmsCelebrationDate(
  pageText: string,
  claimedDate: string,
  title: string,
  searchHints: string[] = [],
): boolean {
  const normalized = pageText.toLowerCase().replace(/\s+/g, ' ');
  const parts = claimedDate.split('-').map(Number);
  if (parts.length !== 3) return false;
  const [year, month, day] = parts;
  if (!year || !month || !day || month < 1 || month > 12) return false;

  const monthLong = MONTH_NAMES_LONG[month - 1];
  const monthShort = MONTH_NAMES_SHORT[month - 1];
  const dayStr = String(day);
  const dayPad = String(day).padStart(2, '0');
  const monthPad = String(month).padStart(2, '0');

  const datePatterns = [
    claimedDate, // 2026-03-04
    `${dayStr} ${monthLong}`, // 4 march
    `${dayPad} ${monthLong}`, // 04 march
    `${monthLong} ${dayStr}`, // march 4
    `${monthLong} ${dayPad}`, // march 04
    `${dayStr} ${monthShort}`, // 4 mar
    `${monthShort} ${dayStr}`, // mar 4
    `${dayStr}/${monthPad}/${year}`,
    `${dayPad}/${monthPad}/${year}`,
    `${dayStr}-${monthShort}-${year}`,
  ];

  const hasDate = datePatterns.some((pat) => normalized.includes(pat));
  if (!hasDate) return false;

  const keywords = new Set<string>();
  const addTokens = (phrase: string) => {
    for (const token of phrase.toLowerCase().split(/[^a-z0-9]+/)) {
      if (token.length >= 3 && !['the', 'day', 'date', 'india', 'festival', 'and', 'for'].includes(token)) {
        keywords.add(token);
      }
    }
  };
  addTokens(title);
  for (const hint of searchHints) addTokens(hint);

  if (keywords.size === 0) return true;
  for (const kw of keywords) {
    if (normalized.includes(kw)) return true;
  }
  return false;
}

/**
 * Pure consensus evaluator over verified source records.
 * - Requires >= 2 independent domains agreeing AND 0 disagreeing for `verified` (confidence >= 0.8).
 * - Prefers authority panchang domains (e.g. drikpanchang.com, timeanddate.com, india.gov.in).
 * - Any disagreement, single-domain evidence, or explicit regional split -> `needs_review`.
 */
export function evaluateVerificationConsensus(params: {
  proposedDate: string;
  verifiedSources: CelebrationVerificationSource[];
  notes: string;
  year: number;
}): CelebrationConsensusResult {
  const { proposedDate, verifiedSources, notes, year } = params;

  // Deduplicate by independent domain (preferring first confirmed entry per domain)
  const byDomain = new Map<string, CelebrationVerificationSource>();
  for (const src of verifiedSources) {
    const dom = src.domain.toLowerCase();
    if (!dom || !src.dateFound.startsWith(`${year}-`)) continue;
    if (!byDomain.has(dom)) {
      byDomain.set(dom, src);
    }
  }

  const uniqueSources = Array.from(byDomain.values());
  if (uniqueSources.length === 0) {
    return {
      resolvedDate: proposedDate,
      status: 'needs_review',
      confidence: 0.25,
      agreeingDomains: 0,
      disagreeingDomains: 0,
      regionalVariation: false,
      verifiedSources: [],
      reason: 'No independently verifiable public source confirmed the date.',
    };
  }

  // Group domains by dateFound with authority weighting
  const buckets = new Map<string, { sources: CelebrationVerificationSource[]; weight: number }>();
  for (const src of uniqueSources) {
    const entry = buckets.get(src.dateFound) ?? { sources: [], weight: 0 };
    entry.sources.push(src);
    entry.weight += isAuthorityDomain(src.domain) ? 1.5 : 1.0;
    buckets.set(src.dateFound, entry);
  }

  const ranked = Array.from(buckets.entries()).sort((a, b) => {
    if (b[1].sources.length !== a[1].sources.length) {
      return b[1].sources.length - a[1].sources.length;
    }
    return b[1].weight - a[1].weight;
  });

  const [bestDate, bestBucket] = ranked[0];
  const agreeingDomains = bestBucket.sources.length;
  const disagreeingDomains = uniqueSources.length - agreeingDomains;

  const regionalVariation =
    /\b(differ|two dates|regional variation|varies by region|both dates|disputed|moon sighting)\b/i.test(
      notes,
    );

  const hasAuthority = bestBucket.sources.some((s) => isAuthorityDomain(s.domain));

  if (
    agreeingDomains >= CELEBRATION_VERIFY_DEFAULTS.MIN_INDEPENDENT_DOMAINS &&
    disagreeingDomains === 0 &&
    !regionalVariation
  ) {
    const baseConf = 0.82 + Math.min(0.12, (agreeingDomains - 2) * 0.05) + (hasAuthority ? 0.05 : 0);
    return {
      resolvedDate: bestDate,
      status: 'verified',
      confidence: Math.min(0.99, Number(baseConf.toFixed(2))),
      agreeingDomains,
      disagreeingDomains: 0,
      regionalVariation: false,
      verifiedSources: uniqueSources,
      reason: `Verified across ${agreeingDomains} independent source domains${hasAuthority ? ' including panchang/calendar authority' : ''}.`,
    };
  }

  const reasonParts: string[] = [];
  if (disagreeingDomains > 0) {
    reasonParts.push(
      `Sources disagreed (${agreeingDomains} domain(s) reported ${bestDate}, ${disagreeingDomains} reported another date)`,
    );
  }
  if (agreeingDomains < CELEBRATION_VERIFY_DEFAULTS.MIN_INDEPENDENT_DOMAINS) {
    reasonParts.push(
      `Only ${agreeingDomains} independent source domain confirmed ${bestDate} (need >= ${CELEBRATION_VERIFY_DEFAULTS.MIN_INDEPENDENT_DOMAINS})`,
    );
  }
  if (regionalVariation) {
    reasonParts.push('Regional date variation noted in sources');
  }

  const partialConfidence =
    disagreeingDomains > 0
      ? 0.45
      : regionalVariation
        ? 0.65
        : agreeingDomains === 1
          ? hasAuthority
            ? 0.65
            : 0.5
          : 0.4;

  return {
    resolvedDate: bestDate,
    status: 'needs_review',
    confidence: partialConfidence,
    agreeingDomains,
    disagreeingDomains,
    regionalVariation,
    verifiedSources: uniqueSources,
    reason: reasonParts.join('; ') || 'Manual review required.',
  };
}

async function defaultGroundedCelebrationCall(params: {
  apiKey: string;
  modelName: string;
  prompt: string;
}): Promise<{
  text: string;
  groundingChunks: Array<{ uri: string; title: string }>;
}> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model: params.modelName,
    contents: params.prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const text = (response.text ?? '').trim();
  const metadata = response.candidates?.[0]?.groundingMetadata;
  const groundingChunks: Array<{ uri: string; title: string }> = [];

  if (Array.isArray(metadata?.groundingChunks)) {
    for (const chunk of metadata.groundingChunks) {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title;
      if (typeof uri === 'string' && (uri.startsWith('https://') || uri.startsWith('http://'))) {
        groundingChunks.push({ uri, title: typeof title === 'string' ? title : '' });
      }
    }
  }

  return { text, groundingChunks };
}

async function fetchAndVerifySourcePageSafe(
  rawUrl: string,
  claimedDate: string,
  title: string,
  searchHints: string[],
  options?: {
    fetchImpl?: FetchLike;
    dnsLookup?: DnsLookupLike;
    skipDns?: boolean;
  },
): Promise<PageVerificationResult> {
  const syncCheck = isSafePublicNewsUrlSync(rawUrl);
  if (!syncCheck.safe) {
    return {
      confirmed: false,
      url: rawUrl,
      domain: extractCleanDomain(rawUrl),
      titleSnippet: '',
      reason: syncCheck.reason ?? 'Unsafe URL',
    };
  }

  const safeCheck = await assertSafePublicUrl(rawUrl, {
    dnsLookup: options?.dnsLookup,
    skipDns: options?.skipDns,
  });
  if (!safeCheck.safe) {
    return {
      confirmed: false,
      url: rawUrl,
      domain: extractCleanDomain(rawUrl),
      titleSnippet: '',
      reason: safeCheck.reason ?? 'SSRF blocked',
    };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  let currentUrl = rawUrl.trim();
  const maxRedirects = 2;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CELEBRATION_VERIFY_DEFAULTS.FETCH_TIMEOUT_MS);
    try {
      const res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'AbhishekGargPortfolioCelebrationVerifier/1.0',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        },
        cache: 'no-store',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc || hop === maxRedirects) {
          return {
            confirmed: false,
            url: currentUrl,
            domain: extractCleanDomain(currentUrl),
            titleSnippet: '',
            reason: 'Redirect limit exceeded',
          };
        }
        const nextUrl = new URL(loc, currentUrl).toString();
        const nextSafe = await assertSafePublicUrl(nextUrl, {
          dnsLookup: options?.dnsLookup,
          skipDns: options?.skipDns,
        });
        if (!nextSafe.safe) {
          return {
            confirmed: false,
            url: currentUrl,
            domain: extractCleanDomain(currentUrl),
            titleSnippet: '',
            reason: nextSafe.reason ?? 'Redirect blocked',
          };
        }
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        return {
          confirmed: false,
          url: currentUrl,
          domain: extractCleanDomain(currentUrl),
          titleSnippet: '',
          reason: `HTTP ${res.status}`,
        };
      }

      const text = (await res.text()).slice(0, 180_000);
      const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
      const cleanTitle = titleMatch.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
      const stripped = text
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');

      const confirmed = pageTextConfirmsCelebrationDate(stripped, claimedDate, title, searchHints);
      return {
        confirmed,
        url: currentUrl,
        domain: extractCleanDomain(currentUrl),
        titleSnippet: cleanTitle || stripped.slice(0, 180),
        reason: confirmed ? undefined : 'Page did not contain both claimed date and celebration name',
      };
    } catch (err) {
      return {
        confirmed: false,
        url: currentUrl,
        domain: extractCleanDomain(currentUrl),
        titleSnippet: '',
        reason: err instanceof Error ? err.message : 'Fetch error',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    confirmed: false,
    url: currentUrl,
    domain: extractCleanDomain(currentUrl),
    titleSnippet: '',
    reason: 'Too many redirects',
  };
}

async function fetchCalendarificSourceForYear(
  day: CelebrationDayRecord,
  year: number,
  fetchImpl: FetchLike = fetch,
): Promise<CelebrationVerificationSource | null> {
  const { CALENDARIFIC_API_KEY } = getEnv();
  if (!CALENDARIFIC_API_KEY) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CELEBRATION_VERIFY_DEFAULTS.FETCH_TIMEOUT_MS);
  try {
    const url = `https://calendarific.com/api/v2/holidays?api_key=${encodeURIComponent(CALENDARIFIC_API_KEY)}&country=IN&year=${year}`;
    const res = await fetchImpl(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      response?: {
        holidays?: Array<{ name?: string; description?: string; date?: { iso?: string } }>;
      };
    };
    const needles = [
      day.title.toLowerCase().replace(/\s*\([^)]*\)/g, '').trim(),
      ...(day.variableInfo?.searchHints ?? []).map((h) => h.toLowerCase()),
    ].filter((n) => n.length >= 3);

    for (const h of json.response?.holidays ?? []) {
      const hName = (h.name ?? '').toLowerCase();
      const iso = h.date?.iso?.slice(0, 10);
      if (!iso || !DATE_KEY_REGEX.test(iso)) continue;
      if (needles.some((needle) => hName.includes(needle) || needle.includes(hName))) {
        return {
          url: `https://calendarific.com/holidays/IN/${year}`,
          domain: 'calendarific.com',
          titleSnippet: `${h.name ?? day.title} — Calendarific India ${year}`,
          dateFound: iso,
          checkedAt: new Date().toISOString(),
        };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface CelebrationVerifyDeps {
  repo: typeof celebrationRepository;
  postRepo: typeof linkedinRepository;
  schedulerRepo: typeof linkedinSchedulerRepository;
  notificationRepo: typeof notificationRepository;
  redis: ReturnType<typeof getRedis>;
  now: () => Date;
  groundedCaller: GroundedCelebrationCaller;
  fetchImpl: FetchLike;
  dnsLookup?: DnsLookupLike;
  skipDns?: boolean;
  bypassKeyPool?: boolean;
}

export class CelebrationVerifyService {
  private readonly deps: CelebrationVerifyDeps;

  constructor(overrides?: Partial<CelebrationVerifyDeps>) {
    this.deps = {
      repo: overrides?.repo ?? celebrationRepository,
      postRepo: overrides?.postRepo ?? linkedinRepository,
      schedulerRepo: overrides?.schedulerRepo ?? linkedinSchedulerRepository,
      notificationRepo: overrides?.notificationRepo ?? notificationRepository,
      redis: overrides?.redis ?? getRedis(),
      now: overrides?.now ?? (() => new Date()),
      groundedCaller: overrides?.groundedCaller ?? defaultGroundedCelebrationCall,
      fetchImpl: overrides?.fetchImpl ?? fetch,
      dnsLookup: overrides?.dnsLookup,
      skipDns: overrides?.skipDns,
      bypassKeyPool: overrides?.bypassKeyPool ?? Boolean(overrides?.groundedCaller),
    };
  }

  private async invalidateCaches(year?: number): Promise<void> {
    await invalidateCalendarCache();
    const years = year
      ? [year]
      : [
          this.deps.now().getUTCFullYear(),
          this.deps.now().getUTCFullYear() + 1,
          this.deps.now().getUTCFullYear() + 2,
        ];
    await Promise.all(
      years.map((y) =>
        this.deps.redis.del(CELEBRATION_REDIS_KEYS.PUBLIC_YEAR_CACHE(y)).catch(() => undefined),
      ),
    );
  }

  async listCelebrations(query: CelebrationListQueryInput): Promise<{
    items: CelebrationListItem[];
    summary: {
      total: number;
      active: number;
      fixed: number;
      computed: number;
      variable: number;
      verified: number;
      needsReview: number;
      unverified: number;
    };
    year: number;
  }> {
    const todayKey = getTodayInTimezone(this.deps.now(), CELEBRATION_DEFAULT_TIMEZONE);
    const currentYear = query.year ?? Number(todayKey.slice(0, 4));
    const [days, allOccurrences] = await Promise.all([
      this.deps.repo.listDays(),
      this.deps.repo.listOccurrences(),
    ]);

    const occByKey = new Map<string, CelebrationOccurrenceRecord[]>();
    for (const occ of allOccurrences) {
      const list = occByKey.get(occ.celebrationKey) ?? [];
      list.push(occ);
      occByKey.set(occ.celebrationKey, list);
    }

    const searchLower = query.search.trim().toLowerCase();
    const allItems: CelebrationListItem[] = days.map((day) => {
      const occs = (occByKey.get(day.key) ?? []).sort((a, b) => a.year - b.year);
      const currentOccurrence = occs.find((o) => o.year === currentYear) ?? null;
      const nextOccurrence =
        occs.find((o) => o.date >= todayKey) ?? currentOccurrence ?? occs[occs.length - 1] ?? null;
      return {
        day,
        currentOccurrence,
        nextOccurrence,
        occurrences: occs,
      };
    });

    const summary = {
      total: allItems.length,
      active: allItems.filter((i) => i.day.active).length,
      fixed: allItems.filter((i) => i.day.kind === 'fixed').length,
      computed: allItems.filter((i) => i.day.kind === 'computed').length,
      variable: allItems.filter((i) => i.day.kind === 'variable').length,
      verified: allItems.filter(
        (i) =>
          i.nextOccurrence?.status === 'verified' ||
          i.nextOccurrence?.status === 'computed' ||
          i.nextOccurrence?.status === 'manual_override',
      ).length,
      needsReview: allItems.filter((i) => i.nextOccurrence?.status === 'needs_review').length,
      unverified: allItems.filter(
        (i) => i.day.kind === 'variable' && (!i.nextOccurrence || i.nextOccurrence.status === 'unverified'),
      ).length,
    };

    const filtered = allItems.filter((item) => {
      if (query.kind !== 'all' && item.day.kind !== query.kind) return false;
      if (query.category !== 'all' && item.day.category !== query.category) return false;
      if (query.active === 'true' && !item.day.active) return false;
      if (query.active === 'false' && item.day.active) return false;
      if (query.status !== 'all') {
        const st = item.nextOccurrence?.status ?? 'unverified';
        if (st !== query.status) return false;
      }
      if (query.month) {
        const dt = item.currentOccurrence?.date ?? item.nextOccurrence?.date ?? '';
        const occMonth = dt ? Number(dt.slice(5, 7)) : item.day.fixed?.month ?? item.day.rule?.month;
        if (occMonth !== query.month) return false;
      }
      if (searchLower) {
        const hay = `${item.day.title} ${item.day.key} ${item.day.summary} ${(item.day.variableInfo?.searchHints ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const aDate = a.nextOccurrence?.date ?? '9999-12-31';
      const bDate = b.nextOccurrence?.date ?? '9999-12-31';
      return aDate.localeCompare(bDate);
    });

    return { items: filtered, summary, year: currentYear };
  }

  async getCelebrationDetail(key: string): Promise<CelebrationListItem> {
    const day = await this.deps.repo.findDayByKey(key);
    if (!day) {
      throw new AppError(ERROR_CODES.NOT_FOUND, `Celebration "${key}" not found.`, 404);
    }
    const occurrences = await this.deps.repo.listOccurrences({ celebrationKey: day.key });
    const todayKey = getTodayInTimezone(this.deps.now(), CELEBRATION_DEFAULT_TIMEZONE);
    const currentYear = Number(todayKey.slice(0, 4));
    const currentOccurrence = occurrences.find((o) => o.year === currentYear) ?? null;
    const nextOccurrence = occurrences.find((o) => o.date >= todayKey) ?? currentOccurrence;
    return { day, currentOccurrence, nextOccurrence, occurrences };
  }

  async createCelebration(input: CelebrationDayCreateInput): Promise<CelebrationDayRecord> {
    const existing = await this.deps.repo.findDayByKey(input.key);
    if (existing) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        `A celebration with key "${input.key}" already exists.`,
        409,
      );
    }
    const created = await this.deps.repo.createDay(input);
    await this.invalidateCaches();
    return created;
  }

  async updateCelebration(
    key: string,
    patch: CelebrationDayUpdateInput,
  ): Promise<CelebrationDayRecord> {
    const updated = await this.deps.repo.updateDay(key, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, `Celebration "${key}" not found.`, 404);
    }
    await this.invalidateCaches();
    return updated;
  }

  async deleteCelebration(key: string): Promise<{ deleted: boolean }> {
    const existing = await this.deps.repo.findDayByKey(key);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, `Celebration "${key}" not found.`, 404);
    }
    const deleted = await this.deps.repo.deleteDay(key);
    await this.invalidateCaches();
    return { deleted };
  }

  async importCelebrations(
    input: CelebrationImportInput,
  ): Promise<{ created: number; updated: number; skipped: number }> {
    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const item of input.items) {
      const existing = await this.deps.repo.findDayByKey(item.key);
      if (existing) {
        if (input.overwriteExisting) {
          await this.deps.repo.updateDay(item.key, {
            title: item.title,
            category: item.category,
            kind: item.kind,
            fixed: item.fixed,
            rule: item.rule,
            variableInfo: item.variableInfo,
            observances: item.observances,
            summary: item.summary,
            postPolicy: item.postPolicy,
            imageHints: item.imageHints,
            regions: item.regions,
            active: item.active,
          });
          updated += 1;
        } else {
          skipped += 1;
        }
      } else {
        await this.deps.repo.createDay(item);
        created += 1;
      }
    }

    await this.invalidateCaches();
    return { created, updated, skipped };
  }

  async getOccurrencesByKey(key: string): Promise<CelebrationOccurrenceRecord[]> {
    const day = await this.deps.repo.findDayByKey(key);
    if (!day) {
      throw new AppError(ERROR_CODES.NOT_FOUND, `Celebration "${key}" not found.`, 404);
    }
    return this.deps.repo.listOccurrences({ celebrationKey: day.key });
  }

  /**
   * Lists occurrences needing review across active & built-in celebrations for the review queue.
   */
  async listReviewQueue(): Promise<CelebrationReviewItem[]> {
    const todayKey = getTodayInTimezone(this.deps.now(), CELEBRATION_DEFAULT_TIMEZONE);
    const [days, needsReviewOccs, allPosts] = await Promise.all([
      this.deps.repo.listDays(),
      this.deps.repo.listOccurrences({ statuses: ['needs_review'], fromDate: todayKey }),
      this.deps.postRepo.listPosts(),
    ]);

    const dayMap = new Map(days.map((d) => [d.key, d]));
    const items: CelebrationReviewItem[] = [];

    for (const occ of needsReviewOccs) {
      const day = dayMap.get(occ.celebrationKey);
      if (!day) continue;
      const linkedPostCount = allPosts.filter(
        (p) =>
          p.status !== 'posted' &&
          p.source?.kind === 'celebration' &&
          p.source.refId === day.key,
      ).length;
      items.push({ occurrence: occ, day, linkedPostCount });
    }

    return items.sort((a, b) => a.occurrence.date.localeCompare(b.occurrence.date));
  }

  /**
   * Returns upcoming verified/computed celebration records for the LinkedIn Scheduler & Content Plan.
   * Variable celebrations that are NOT `verified` or `manual_override` are excluded by the guard rule.
   */
  async getUpcomingPostableCelebrations(
    windowDays = 30,
    referenceDate: Date = this.deps.now(),
  ): Promise<UpcomingCelebrationRecord[]> {
    const todayKey = getTodayInTimezone(referenceDate, CELEBRATION_DEFAULT_TIMEZONE);
    const endDate = new Date(referenceDate.getTime() + windowDays * 86_400_000);
    const endKey = getTodayInTimezone(endDate, CELEBRATION_DEFAULT_TIMEZONE);

    const [days, occurrences] = await Promise.all([
      this.deps.repo.listDays({ activeOnly: true }),
      this.deps.repo.listOccurrences({ fromDate: todayKey, toDate: endKey }),
    ]);

    const dayMap = new Map(days.map((d) => [d.key, d]));
    const results: UpcomingCelebrationRecord[] = [];

    for (const occ of occurrences) {
      const day = dayMap.get(occ.celebrationKey);
      if (!day) continue;
      const guard = isCelebrationOccurrencePostable(day, occ);
      if (!guard.allowed) continue;

      const daysAway = diffDateKeys(occ.date, todayKey);
      if (daysAway < 0 || daysAway > windowDays) continue;

      results.push({
        id: day.key,
        title: day.title,
        date: occ.date,
        daysAway,
        category:
          day.category === 'religious-global' || day.category === 'custom'
            ? 'global'
            : day.category,
        summary: day.summary,
        source: 'builtin',
      });
    }

    return results.sort((a, b) => a.daysAway - b.daysAway);
  }

  /**
   * Public celebration feed for a given year — returns ONLY verified/computed/manual_override
   * active celebrations, cached in Redis for 30m.
   */
  async getPublicCelebrationsForYear(year?: number): Promise<PublicCelebrationOccurrenceDto[]> {
    const targetYear =
      year ?? Number(getTodayInTimezone(this.deps.now(), CELEBRATION_DEFAULT_TIMEZONE).slice(0, 4));
    const cacheKey = CELEBRATION_REDIS_KEYS.PUBLIC_YEAR_CACHE(targetYear);

    const cached = await this.deps.redis
      .get<PublicCelebrationOccurrenceDto[]>(cacheKey)
      .catch(() => null);
    if (Array.isArray(cached) && cached.length > 0) {
      return cached;
    }

    const [days, occurrences] = await Promise.all([
      this.deps.repo.listDays({ activeOnly: true }),
      this.deps.repo.listOccurrences({
        year: targetYear,
        statuses: ['computed', 'verified', 'manual_override'],
      }),
    ]);

    const dayMap = new Map(days.map((d) => [d.key, d]));
    const items: PublicCelebrationOccurrenceDto[] = [];

    for (const occ of occurrences) {
      const day = dayMap.get(occ.celebrationKey);
      if (!day) continue;
      items.push({
        key: day.key,
        title: day.title,
        category: day.category,
        kind: day.kind,
        year: occ.year,
        date: occ.date,
        observanceDates: occ.observanceDates,
        status: occ.status,
        summary: day.summary,
        regions: day.regions,
      });
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    await this.deps.redis
      .set(cacheKey, items, { ex: CELEBRATION_REDIS_KEYS.PUBLIC_CACHE_TTL_SECONDS })
      .catch(() => undefined);

    return items;
  }

  /**
   * Guard rule enforced by LinkedIn post generator & scheduler:
   * rejects unverified variable celebrations with exact reason `'date not verified'`.
   */
  async assertCelebrationDateVerified(
    celebrationKey: string,
    year: number,
  ): Promise<{
    allowed: boolean;
    reason?: string;
    day: CelebrationDayRecord | null;
    occurrence: CelebrationOccurrenceRecord | null;
  }> {
    const day = await this.deps.repo.findDayByKey(celebrationKey);
    if (!day) {
      return { allowed: true, day: null, occurrence: null };
    }
    const occurrence = await this.deps.repo.findOccurrenceByKeyAndYear(day.key, year);
    const guard = isCelebrationOccurrencePostable(day, occurrence);
    return {
      allowed: guard.allowed,
      reason: guard.reason,
      day,
      occurrence,
    };
  }

  /**
   * Reschedules any unposted LinkedIn posts linked to `celebrationKey` when a verified date shifts.
   */
  private async rescheduleLinkedPosts(
    day: CelebrationDayRecord,
    oldDate: string | null,
    newDate: string,
  ): Promise<number> {
    const [posts, settings] = await Promise.all([
      this.deps.postRepo.listPosts(),
      this.deps.schedulerRepo.getSettings(),
    ]);

    let rescheduled = 0;
    for (const post of posts) {
      if (post.status === 'posted' || post.status === 'publishing' || post.status === 'rejected') {
        continue;
      }
      const isLinked =
        post.source?.kind === 'celebration' &&
        (post.source.refId === day.key ||
          (oldDate && post.scheduledDate === oldDate && post.title.toLowerCase().includes(day.title.toLowerCase().slice(0, 12))));
      if (!isLinked) continue;
      if (post.scheduledDate === newDate) continue;

      const scheduledFor = buildScheduledForIso(newDate, post.preferredTime, settings.timezone);
      await this.deps.postRepo.updatePost(post.id, {
        scheduledDate: newDate,
        scheduledFor,
        notes: `${post.notes ? `${post.notes}\n` : ''}Auto-rescheduled from ${oldDate ?? post.scheduledDate ?? 'unset'} to ${newDate} after verified celebration date update.`,
      });
      rescheduled += 1;
    }

    return rescheduled;
  }

  /**
   * Pauses unposted scheduled/approved LinkedIn posts linked to a celebration whose date needs review.
   */
  private async pauseLinkedPostsForReview(
    day: CelebrationDayRecord,
    reason: string,
  ): Promise<number> {
    const posts = await this.deps.postRepo.listPosts();
    let paused = 0;

    for (const post of posts) {
      if (post.status !== 'scheduled' && post.status !== 'approved') continue;
      if (post.source?.kind !== 'celebration' || post.source.refId !== day.key) continue;

      await this.deps.postRepo.updatePost(post.id, {
        status: 'blocked',
        autopilot: false,
        lastError: `Celebration date needs review: ${reason}`.slice(0, 400),
        error: `Celebration date needs review: ${reason}`.slice(0, 400),
      });
      paused += 1;
    }

    return paused;
  }

  /**
   * Calls Gemini with Google Search grounding (using keyPool + cooldowns, max 2 grounded calls).
   */
  private async runGroundedDateQuery(
    day: CelebrationDayRecord,
    year: number,
  ): Promise<{
    parsed: GroundedCelebrationResponse | null;
    groundingChunks: Array<{ uri: string; title: string }>;
    callsUsed: number;
    error?: string;
  }> {
    const { GEMINI_MODEL } = getEnv();
    const modelName = GEMINI_MODEL || 'gemini-4-hydrogen';
    const prompt = buildCelebrationVerificationPrompt(day, year);

    const totalKeys = this.deps.bypassKeyPool
      ? 1
      : getProviderKeys('gemini').length;
    if (totalKeys === 0) {
      return {
        parsed: null,
        groundingChunks: [],
        callsUsed: 0,
        error: 'No Gemini API keys configured for grounded celebration verification.',
      };
    }

    let callsUsed = 0;
    let lastError = '';

    for (let attempt = 0; attempt < Math.min(totalKeys, CELEBRATION_VERIFY_DEFAULTS.MAX_GROUNDED_CALLS_PER_VERIFICATION); attempt += 1) {
      const selected = this.deps.bypassKeyPool
        ? { key: 'injected-key', index: 0, maskedId: 'gemini#mock' }
        : await acquireKey('gemini');

      if (!selected) {
        lastError = 'All Gemini keys are currently on cooldown.';
        break;
      }

      try {
        callsUsed += 1;
        const response = await this.deps.groundedCaller({
          apiKey: selected.key,
          modelName,
          prompt,
        });

        const rawObj = extractJsonObject(response.text);
        const parsedJson = JSON.parse(rawObj) as unknown;
        const validated = groundedCelebrationResponseSchema.safeParse(parsedJson);

        if (validated.success) {
          return {
            parsed: validated.data,
            groundingChunks: response.groundingChunks,
            callsUsed,
          };
        }

        // One repair call if budget allows
        if (callsUsed < CELEBRATION_VERIFY_DEFAULTS.MAX_GROUNDED_CALLS_PER_VERIFICATION) {
          callsUsed += 1;
          const repaired = await this.deps.groundedCaller({
            apiKey: selected.key,
            modelName,
            prompt: `${prompt}\n\nYour previous JSON failed validation: ${validated.error.issues.map((i) => i.message).join(', ')}. Return ONLY valid JSON.`,
          });
          const repValidated = groundedCelebrationResponseSchema.safeParse(
            JSON.parse(extractJsonObject(repaired.text)),
          );
          if (repValidated.success) {
            return {
              parsed: repValidated.data,
              groundingChunks:
                repaired.groundingChunks.length > 0
                  ? repaired.groundingChunks
                  : response.groundingChunks,
              callsUsed,
            };
          }
        }

        lastError = `Invalid JSON returned from grounded search`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastError = msg;
        if (!this.deps.bypassKeyPool) {
          if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
            await markKeyCooldown('gemini', selected.index, AI_COOLDOWN_MINUTES);
            continue;
          }
          if (msg.includes('401') || msg.includes('403') || msg.includes('API_KEY_INVALID')) {
            await markKeyDead('gemini', selected.index);
            continue;
          }
        }
        break;
      }
    }

    return {
      parsed: null,
      groundingChunks: [],
      callsUsed,
      error: lastError || 'Grounded celebration search failed',
    };
  }

  /**
   * Verifies a single celebration for a given year:
   * - Fixed/computed: recomputes deterministically via pure date engine.
   * - Variable: runs Gemini Google Search grounding + optional Calendarific + SSRF-safe source fetch
   *   and evaluates >=2 independent domain consensus.
   */
  async verifyCelebrationForYear(
    celebrationKey: string,
    year?: number,
  ): Promise<CelebrationVerificationOutcome & { groundedCallsUsed: number }> {
    const day = await this.deps.repo.findDayByKey(celebrationKey);
    if (!day) {
      throw new AppError(ERROR_CODES.NOT_FOUND, `Celebration "${celebrationKey}" not found.`, 404);
    }

    const todayKey = getTodayInTimezone(this.deps.now(), CELEBRATION_DEFAULT_TIMEZONE);
    const targetYear = year ?? Number(todayKey.slice(0, 4));
    const nowIso = this.deps.now().toISOString();
    const existing = await this.deps.repo.findOccurrenceByKeyAndYear(day.key, targetYear);

    // Deterministic fixed or computed celebration
    if (day.kind !== 'variable') {
      const computed = resolveDeterministicDateForYear(day, targetYear);
      if (!computed) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Could not compute deterministic date for "${day.title}" (${targetYear}).`,
          400,
        );
      }

      if (existing?.lockedByAdmin) {
        const lockedDiscrepancy = existing.date !== computed.date;
        return {
          celebrationKey: day.key,
          title: day.title,
          year: targetYear,
          previousDate: existing.date,
          resolvedDate: existing.date,
          status: existing.status,
          confidence: existing.confidence,
          changed: false,
          lockedDiscrepancy,
          rescheduledPosts: 0,
          pausedPosts: 0,
          sourcesChecked: 0,
          agreeingDomains: 0,
          disagreeingDomains: 0,
          notes: lockedDiscrepancy
            ? `Admin override (${existing.date}) kept despite computed date (${computed.date}).`
            : 'Admin override matches computed rule.',
          occurrence: existing,
          groundedCallsUsed: 0,
        };
      }

      const changed = Boolean(existing && existing.date !== computed.date);
      const saved = await this.deps.repo.upsertOccurrence({
        celebrationKey: day.key,
        year: targetYear,
        date: computed.date,
        observanceDates: computed.observanceDates,
        status: 'computed',
        confidence: 1,
        verifiedAt: nowIso,
        verifiedBy: 'rules',
        previousDate: changed ? existing?.date ?? null : (existing?.previousDate ?? null),
        changeLogEntry: changed
          ? {
              at: nowIso,
              from: existing?.date ?? null,
              to: computed.date,
              reason: 'Deterministic rule recalculation',
              by: 'rules',
            }
          : undefined,
      });

      await this.invalidateCaches(targetYear);
      return {
        celebrationKey: day.key,
        title: day.title,
        year: targetYear,
        previousDate: existing?.date ?? null,
        resolvedDate: computed.date,
        status: 'computed',
        confidence: 1,
        changed,
        lockedDiscrepancy: false,
        rescheduledPosts: 0,
        pausedPosts: 0,
        sourcesChecked: 0,
        agreeingDomains: 0,
        disagreeingDomains: 0,
        notes: 'Deterministically computed by rule engine.',
        occurrence: saved,
        groundedCallsUsed: 0,
      };
    }

    // Variable celebration: grounded web search + cross-verification
    const grounded = await this.runGroundedDateQuery(day, targetYear);
    const calendarificSource = await fetchCalendarificSourceForYear(
      day,
      targetYear,
      this.deps.fetchImpl,
    );

    if (!grounded.parsed && !calendarificSource) {
      const fallbackDate = existing?.date ?? `${targetYear}-01-01`;
      if (existing?.lockedByAdmin) {
        return {
          celebrationKey: day.key,
          title: day.title,
          year: targetYear,
          previousDate: existing.date,
          resolvedDate: existing.date,
          status: existing.status,
          confidence: existing.confidence,
          changed: false,
          lockedDiscrepancy: false,
          rescheduledPosts: 0,
          pausedPosts: 0,
          sourcesChecked: 0,
          agreeingDomains: 0,
          disagreeingDomains: 0,
          notes: grounded.error || 'Verification unavailable; admin-locked date retained.',
          occurrence: existing,
          groundedCallsUsed: grounded.callsUsed,
        };
      }

      const saved = await this.deps.repo.upsertOccurrence({
        celebrationKey: day.key,
        year: targetYear,
        date: fallbackDate,
        observanceDates:
          existing?.observanceDates ?? resolveObservanceDates(fallbackDate, day.observances),
        status: 'needs_review',
        confidence: 0.2,
        verifiedAt: nowIso,
        verifiedBy: 'ai-grounded',
      });
      const pausedPosts = await this.pauseLinkedPostsForReview(
        day,
        grounded.error || 'Grounded search unavailable',
      );
      await this.deps.notificationRepo
        .create({
          type: 'cron',
          severity: 'warning',
          title: `Celebration needs review: ${day.title} (${targetYear})`,
          message: `Could not verify ${day.title} for ${targetYear}: ${grounded.error || 'no verified sources'}. Please verify and lock the date.`,
          href: `${ADMIN_ROUTES.CALENDAR_CELEBRATIONS}?key=${encodeURIComponent(day.key)}`,
        })
        .catch(() => undefined);

      await this.invalidateCaches(targetYear);
      return {
        celebrationKey: day.key,
        title: day.title,
        year: targetYear,
        previousDate: existing?.date ?? null,
        resolvedDate: fallbackDate,
        status: 'needs_review',
        confidence: 0.2,
        changed: false,
        lockedDiscrepancy: false,
        rescheduledPosts: 0,
        pausedPosts,
        sourcesChecked: 0,
        agreeingDomains: 0,
        disagreeingDomains: 0,
        notes: grounded.error || 'Grounded verification returned no valid sources.',
        occurrence: saved,
        groundedCallsUsed: grounded.callsUsed,
      };
    }

    // Collect candidate URLs from structured sources + grounding chunks
    const candidates: Array<{ url: string; dateFound: string; snippet: string }> = [];
    const seenUrls = new Set<string>();
    const mainDateCandidate =
      grounded.parsed?.mainDate ?? calendarificSource?.dateFound ?? existing?.date ?? `${targetYear}-01-01`;

    for (const s of grounded.parsed?.sources ?? []) {
      if (!seenUrls.has(s.url)) {
        seenUrls.add(s.url);
        candidates.push({ url: s.url, dateFound: s.dateFound, snippet: s.snippet });
      }
    }
    for (const chunk of grounded.groundingChunks) {
      if (!seenUrls.has(chunk.uri) && candidates.length < 6) {
        seenUrls.add(chunk.uri);
        candidates.push({
          url: chunk.uri,
          dateFound: mainDateCandidate,
          snippet: chunk.title,
        });
      }
    }

    // SSRF-safe fetch each candidate (5s timeout) and verify page confirms claimed date + festival name
    const verifiedSources: CelebrationVerificationSource[] = [];
    const searchHints = day.variableInfo?.searchHints ?? [];

    const checkResults = await Promise.all(
      candidates.slice(0, 6).map(async (cand) => {
        const res = await fetchAndVerifySourcePageSafe(
          cand.url,
          cand.dateFound,
          day.title,
          searchHints,
          {
            fetchImpl: this.deps.fetchImpl,
            dnsLookup: this.deps.dnsLookup,
            skipDns: this.deps.skipDns,
          },
        );
        return { cand, res };
      }),
    );

    for (const { cand, res } of checkResults) {
      if (res.confirmed) {
        verifiedSources.push({
          url: res.url,
          domain: res.domain,
          titleSnippet: res.titleSnippet || cand.snippet,
          dateFound: cand.dateFound,
          checkedAt: nowIso,
        });
      }
    }

    if (calendarificSource) {
      verifiedSources.push(calendarificSource);
    }

    const consensus = evaluateVerificationConsensus({
      proposedDate: mainDateCandidate,
      verifiedSources,
      notes: grounded.parsed?.notes ?? '',
      year: targetYear,
    });

    // Respect locked admin override: NEVER overwrite, still report discrepancies
    if (existing?.lockedByAdmin) {
      const lockedDiscrepancy =
        consensus.status === 'verified' && consensus.resolvedDate !== existing.date;
      if (lockedDiscrepancy) {
        await this.deps.notificationRepo
          .create({
            type: 'cron',
            severity: 'warning',
            title: `Locked celebration discrepancy: ${day.title} (${targetYear})`,
            message: `Sources reported ${consensus.resolvedDate} (${consensus.agreeingDomains} domains), but admin-locked date ${existing.date} was preserved.`,
            href: `${ADMIN_ROUTES.CALENDAR_CELEBRATIONS}?key=${encodeURIComponent(day.key)}`,
          })
          .catch(() => undefined);
      }

      return {
        celebrationKey: day.key,
        title: day.title,
        year: targetYear,
        previousDate: existing.date,
        resolvedDate: existing.date,
        status: existing.status,
        confidence: existing.confidence,
        changed: false,
        lockedDiscrepancy,
        rescheduledPosts: 0,
        pausedPosts: 0,
        sourcesChecked: candidates.length + (calendarificSource ? 1 : 0),
        agreeingDomains: consensus.agreeingDomains,
        disagreeingDomains: consensus.disagreeingDomains,
        notes: lockedDiscrepancy
          ? `Locked override (${existing.date}) preserved; external sources suggested ${consensus.resolvedDate}.`
          : `Locked override (${existing.date}) confirmed; no change applied.`,
        occurrence: existing,
        groundedCallsUsed: grounded.callsUsed,
      };
    }

    const oldDate = existing?.date ?? null;
    const dateChanged = Boolean(oldDate && oldDate !== consensus.resolvedDate);

    // Build observance dates: prefer verified observance dates when consensus matched mainDate, else compute from offsetDays
    let observanceDates: CelebrationObservanceDate[] = resolveObservanceDates(
      consensus.resolvedDate,
      day.observances,
    );
    if (
      grounded.parsed &&
      grounded.parsed.mainDate === consensus.resolvedDate &&
      grounded.parsed.observances.length > 0 &&
      day.observances.length > 0
    ) {
      observanceDates = day.observances.map((obs) => {
        const matched = grounded.parsed!.observances.find(
          (o) => o.label.toLowerCase() === obs.label.toLowerCase(),
        );
        return {
          label: obs.label,
          date: matched?.date ?? resolveObservanceDates(consensus.resolvedDate, [obs])[0].date,
        };
      });
    }

    const saved = await this.deps.repo.upsertOccurrence({
      celebrationKey: day.key,
      year: targetYear,
      date: consensus.resolvedDate,
      observanceDates,
      status: consensus.status,
      confidence: consensus.confidence,
      sources: consensus.verifiedSources,
      verifiedAt: nowIso,
      verifiedBy: 'ai-grounded',
      previousDate: dateChanged ? oldDate : (existing?.previousDate ?? null),
      changeLogEntry:
        dateChanged || !existing
          ? {
              at: nowIso,
              from: oldDate,
              to: consensus.resolvedDate,
              reason: consensus.reason,
              by: 'ai-grounded',
            }
          : undefined,
    });

    let rescheduledPosts = 0;
    let pausedPosts = 0;

    if (consensus.status === 'verified' && dateChanged) {
      rescheduledPosts = await this.rescheduleLinkedPosts(day, oldDate, consensus.resolvedDate);
      await this.deps.notificationRepo
        .create({
          type: 'cron',
          severity: 'info',
          title: `Celebration date updated: ${day.title} (${targetYear})`,
          message: `Verified date shifted from ${oldDate} to ${consensus.resolvedDate} (${consensus.agreeingDomains} independent sources).${rescheduledPosts > 0 ? ` Rescheduled ${rescheduledPosts} unposted LinkedIn draft(s).` : ''}`,
          href: `${ADMIN_ROUTES.CALENDAR_CELEBRATIONS}?key=${encodeURIComponent(day.key)}`,
        })
        .catch(() => undefined);
    } else if (consensus.status === 'needs_review') {
      pausedPosts = await this.pauseLinkedPostsForReview(day, consensus.reason);
      await this.deps.notificationRepo
        .create({
          type: 'cron',
          severity: 'warning',
          title: `Celebration date needs review: ${day.title} (${targetYear})`,
          message: `${consensus.reason}.${pausedPosts > 0 ? ` Paused ${pausedPosts} linked scheduled post(s).` : ''}`,
          href: `${ADMIN_ROUTES.CALENDAR_CELEBRATIONS}?key=${encodeURIComponent(day.key)}`,
        })
        .catch(() => undefined);
    }

    await this.invalidateCaches(targetYear);

    return {
      celebrationKey: day.key,
      title: day.title,
      year: targetYear,
      previousDate: oldDate,
      resolvedDate: consensus.resolvedDate,
      status: consensus.status,
      confidence: consensus.confidence,
      changed: dateChanged,
      lockedDiscrepancy: false,
      rescheduledPosts,
      pausedPosts,
      sourcesChecked: candidates.length + (calendarificSource ? 1 : 0),
      agreeingDomains: consensus.agreeingDomains,
      disagreeingDomains: consensus.disagreeingDomains,
      notes: consensus.reason,
      occurrence: saved,
      groundedCallsUsed: grounded.callsUsed,
    };
  }

  /**
   * Manual admin override: sets date + locks (`manual_override`), or unlocks an occurrence.
   */
  async overrideOccurrence(
    occurrenceId: string,
    input: CelebrationOverrideInput,
  ): Promise<{ occurrence: CelebrationOccurrenceRecord; rescheduledPosts: number }> {
    const existing = await this.deps.repo.findOccurrenceById(occurrenceId);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Celebration occurrence not found.', 404);
    }
    const day = await this.deps.repo.findDayByKey(existing.celebrationKey);
    if (!day) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Parent celebration definition not found.', 404);
    }

    const nowIso = this.deps.now().toISOString();

    if (input.unlockOnly) {
      const nextStatus: CelebrationOccurrenceStatus =
        day.kind === 'variable' ? 'needs_review' : 'computed';
      const updated = await this.deps.repo.updateOccurrenceById(occurrenceId, {
        lockedByAdmin: false,
        status: nextStatus,
        changeLogEntry: {
          at: nowIso,
          from: existing.date,
          to: existing.date,
          reason: input.reason || 'Unlocked by admin for automatic verification',
          by: 'admin',
        },
      });
      await this.invalidateCaches(existing.year);
      return { occurrence: updated ?? existing, rescheduledPosts: 0 };
    }

    const nextDate = input.date ?? existing.date;
    const dateChanged = nextDate !== existing.date;
    const observanceDates = resolveObservanceDates(nextDate, day.observances);

    const updated = await this.deps.repo.updateOccurrenceById(occurrenceId, {
      date: nextDate,
      observanceDates,
      status: 'manual_override',
      confidence: 1,
      verifiedAt: nowIso,
      verifiedBy: 'admin',
      previousDate: dateChanged ? existing.date : existing.previousDate,
      lockedByAdmin: input.lockedByAdmin,
      changeLogEntry: {
        at: nowIso,
        from: existing.date,
        to: nextDate,
        reason: input.reason,
        by: 'admin',
      },
    });

    const rescheduledPosts = dateChanged
      ? await this.rescheduleLinkedPosts(day, existing.date, nextDate)
      : 0;

    await this.invalidateCaches(existing.year);
    return { occurrence: updated ?? existing, rescheduledPosts };
  }

  /**
   * AI Suggest helper: drafts a structured celebration definition (rule/variableInfo/imageHints/postPolicy)
   * from a natural-language festival or tech day name.
   */
  async suggestCelebrationDraft(topic: string): Promise<CelebrationDayCreateInput> {
    const schema = z.object({
      key: z.string().min(2).max(80),
      title: z.string().min(2).max(160),
      category: z.enum([
        'indian-national',
        'indian-festival',
        'tech-engineering',
        'global',
        'religious-global',
        'custom',
      ]),
      kind: z.enum(['fixed', 'computed', 'variable']),
      fixed: z.object({ month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) }).optional(),
      rule: z
        .object({
          type: z.enum(['nth-weekday', 'day-of-year', 'offset-from']),
          month: z.number().int().min(1).max(12).optional(),
          weekday: z.number().int().min(0).max(6).optional(),
          n: z.number().int().min(-1).max(5).optional(),
          dayOfYear: z.number().int().min(1).max(366).optional(),
        })
        .optional(),
      variableInfo: z
        .object({
          calendarSystem: z.enum(['hindu-lunar', 'islamic', 'solar-regional', 'other']),
          authority: z.string(),
          searchHints: z.array(z.string()),
          regionNotes: z.string(),
        })
        .optional(),
      observances: z.array(z.object({ label: z.string(), offsetDays: z.number().int() })).default([]),
      summary: z.string().min(4).max(500),
      postPolicy: z.object({
        postOn: z.enum(['day', 'eve', 'both']).default('day'),
        leadDays: z.number().int().min(0).max(14).default(3),
        tone: z.string(),
        avoidTopics: z.array(z.string()).default([]),
      }),
      imageHints: z.object({
        motifs: z.array(z.string()),
        mood: z.string(),
        avoid: z.array(z.string()),
      }),
      regions: z.array(z.string()).default(['IN']),
    });

    const result = await generate({
      task: 'content-suggest',
      system:
        'You classify Indian/global celebrations and tech days accurately as fixed, computed, or variable (lunar/solar). Never put deities or text-on-flags in imageHints. Return strict JSON.',
      prompt: `Create a CelebrationDay configuration for: "${topic}". If it follows Hindu lunar, Islamic lunar, or solar transit calendar, set kind="variable" and include variableInfo with authority="Drik Panchang, New Delhi" and alternate searchHints.`,
      json: schema,
    });

    if (!result.data) {
      throw new AppError(ERROR_CODES.AI_ERROR, 'AI did not return a celebration suggestion.', 502);
    }

    const slug = result.data.key
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-celebration';

    return {
      ...result.data,
      key: slug,
      active: true,
      isBuiltIn: false,
    };
  }

  /**
   * Daily cron task `'celebration-verify'`:
   * Runs BEFORE `'linkedin-generate'` and `'linkedin-publish'`.
   * Uses a Redis lock, respects time budget & grounded call budget, verifies upcoming variable
   * celebrations at 120d / 30d / 7d (and 1d before for eve/both), and outputs the standard daily report line.
   */
  async runDailyCelebrationVerificationCron(
    timeBudgetMs?: number,
  ): Promise<CelebrationCronSummary> {
    const startedMs = Date.now();
    const effectiveBudgetMs = Math.min(
      CELEBRATION_VERIFY_DEFAULTS.CRON_TIME_BUDGET_MS,
      typeof timeBudgetMs === 'number' && timeBudgetMs > 0
        ? timeBudgetMs
        : CELEBRATION_VERIFY_DEFAULTS.CRON_TIME_BUDGET_MS,
    );
    const lockKey = CELEBRATION_VERIFY_DEFAULTS.CRON_LOCK_KEY;
    const lockAcquired = await this.deps.redis
      .set(lockKey, new Date().toISOString(), {
        nx: true,
        ex: CELEBRATION_VERIFY_DEFAULTS.CRON_LOCK_TTL_SECONDS,
      })
      .catch(() => 'OK');

    if (!lockAcquired) {
      return {
        checked: 0,
        verified: 0,
        changed: 0,
        needsReview: 0,
        skippedLocked: 0,
        skippedByLock: true,
        groundedCallsUsed: 0,
        durationMs: Math.max(1, Date.now() - startedMs),
        reportLine: 'Celebration dates: 0 verified, 0 changed, 0 need review (lock active)',
        errors: [],
      };
    }

    let checked = 0;
    let verified = 0;
    let changed = 0;
    let needsReview = 0;
    let skippedLocked = 0;
    let groundedCallsUsed = 0;
    const errors: string[] = [];

    try {
      const now = this.deps.now();
      await this.deps.repo.ensureSeeded();
      await this.deps.repo.ensureRollingOccurrences(now);

      const todayKey = getTodayInTimezone(now, CELEBRATION_DEFAULT_TIMEZONE);
      const currentYear = Number(todayKey.slice(0, 4));
      const candidateYears = [currentYear, currentYear + 1];

      const [days, occurrences] = await Promise.all([
        this.deps.repo.listDays({ activeOnly: true }),
        this.deps.repo.listOccurrences(),
      ]);

      const occMap = new Map<string, CelebrationOccurrenceRecord>();
      for (const occ of occurrences) {
        occMap.set(`${occ.celebrationKey}:${occ.year}`, occ);
      }

      const variableDays = days.filter((d) => d.kind === 'variable');

      for (const day of variableDays) {
        if (
          Date.now() - startedMs >= effectiveBudgetMs ||
          checked >= CELEBRATION_VERIFY_DEFAULTS.CRON_MAX_VERIFICATIONS_PER_RUN
        ) {
          break;
        }

        for (const yr of candidateYears) {
          if (
            Date.now() - startedMs >= effectiveBudgetMs ||
            checked >= CELEBRATION_VERIFY_DEFAULTS.CRON_MAX_VERIFICATIONS_PER_RUN
          ) {
            break;
          }

          const existing = occMap.get(`${day.key}:${yr}`) ?? null;
          const dueCheck = shouldVerifyOccurrence(day, existing, todayKey);
          if (!dueCheck.due) continue;

          checked += 1;
          try {
            const outcome = await this.verifyCelebrationForYear(day.key, yr);
            groundedCallsUsed += outcome.groundedCallsUsed;
            if (outcome.occurrence.lockedByAdmin) {
              skippedLocked += 1;
            }
            if (outcome.status === 'verified') verified += 1;
            if (outcome.changed) changed += 1;
            if (outcome.status === 'needs_review') needsReview += 1;
          } catch (err) {
            const msg = sanitizeErrorMessage(
              err instanceof Error ? err.message : `Verification failed for ${day.key} (${yr})`,
            );
            errors.push(`${day.title} (${yr}): ${msg}`);
            logger.warn('Daily celebration verification item failed', {
              key: day.key,
              year: yr,
              error: msg,
            });
          }
        }
      }

      // Also include any previously-flagged upcoming needs_review count for visibility
      const totalNeedsReview = Math.max(needsReview, await this.deps.repo.countNeedsReview());
      const reportLine = `Celebration dates: ${verified} verified, ${changed} changed, ${totalNeedsReview} need review`;

      return {
        checked,
        verified,
        changed,
        needsReview: totalNeedsReview,
        skippedLocked,
        skippedByLock: false,
        groundedCallsUsed,
        durationMs: Math.max(1, Date.now() - startedMs),
        reportLine,
        errors,
      };
    } finally {
      await this.deps.redis.del(lockKey).catch(() => undefined);
    }
  }
}

export const celebrationVerifyService = new CelebrationVerifyService();
