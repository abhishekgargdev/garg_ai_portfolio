import { getEnv } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import {
  NEWS_BUDGET_TTL_SECONDS,
  NEWS_CACHE_TTL_SECONDS,
  NEWS_CATEGORIES,
  NEWS_CATEGORY_DEFINITIONS,
  NEWS_CRON_TIME_BUDGET_MS,
  NEWS_MIN_VERIFIED_BEFORE_FALLBACK,
  NEWS_SUMMARY_MAX_WORDS,
  NEWS_TARGET_BATCH_SIZE,
  type NewsCategory,
  type NewsMode,
  type NewsSourceType,
} from '@/constants/news';
import {
  buildCelebrationNewsItems,
  computeUrlHash,
  deduplicateNewsItems,
  extractDomain,
  fetchGeminiGroundedNews,
  fetchGrokLiveSearchNews,
  fetchLayer2RssAndFreeNews,
  fetchPageHeadSafe,
  hasMeaningfulTitleOverlap,
  isDomainBlocked,
  isSafePublicNewsUrlSync,
  isWithinAgeWindow,
  scoreNewsItem,
  truncateWords,
  type DnsLookupLike,
  type FetchLike,
  type GeminiGroundedCaller,
  type RssFallbackDeps,
  type SafePageHeadResult,
} from '@/lib/ai/news';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { getRedis } from '@/lib/redis';
import {
  newsRepository,
  type UpsertNewsIdeaInput,
} from '@/repositories/news.repository';
import type { TargetRecord } from '@/types/linkedin';
import type {
  GroundedBudgetStatus,
  NewsEngineSettings,
  NewsFeedResponseData,
  NewsIdeaRecord,
  NewsItemPatchInput,
  NewsQueryFilterInput,
  NewsRefreshRequestInput,
  NewsRefreshSummary,
  NewsSettingsPatchInput,
} from '@/types/news';

export interface NewsCandidateInput {
  sourceType: NewsSourceType;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string | null;
  whyItMatters: string;
  postAngle: string;
  provider: string;
  aiRelevanceHint?: number;
  companyId?: string | null;
  companyName?: string | null;
  groundingQueries?: string[];
}

export interface NewsServiceDeps {
  now?: () => Date;
  envNewsMode?: NewsMode;
  groundedCaller?: GeminiGroundedCaller;
  fetchPageHead?: (url: string) => Promise<SafePageHeadResult>;
  rssFetcher?: typeof fetchLayer2RssAndFreeNews;
  grokFetcher?: typeof fetchGrokLiveSearchNews;
  rssDeps?: RssFallbackDeps;
  fetchImpl?: FetchLike;
  dnsLookup?: DnsLookupLike;
  skipDns?: boolean;
  skipCelebrationAi?: boolean;
}

/**
 * Returns the YYYY-MM-DD calendar date in Asia/Kolkata (IST) so daily grounded search
 * quota resets cleanly at midnight IST.
 */
export function getIstDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Guards the LinkedIn auto-scheduler so unverified news stories are never auto-published
 * without explicit manual verification by the admin.
 */
export function canAutoScheduleLinkedinPost(
  post: { sourceIdeaId?: string | null; title?: string },
  linkedIdea: Pick<NewsIdeaRecord, 'verified' | 'sourceType'> | null,
): { allowed: boolean; reason?: string } {
  if (!post.sourceIdeaId || !linkedIdea) {
    return { allowed: true };
  }
  if (!linkedIdea.verified) {
    return {
      allowed: false,
      reason:
        'Blocked from auto-scheduler: linked news item is unverified and requires manual review/approval.',
    };
  }
  return { allowed: true };
}

function resolveEffectiveNewsMode(
  settings: NewsEngineSettings,
  budget: GroundedBudgetStatus,
  envModeOverride?: NewsMode,
  requestModeOverride?: NewsMode,
): { effectiveMode: NewsMode; rssOnlyReason: string | null } {
  const envMode = envModeOverride ?? getEnv().NEWS_MODE;

  if (requestModeOverride === 'rss-only') {
    return {
      effectiveMode: 'rss-only',
      rssOnlyReason: 'Manual RSS-only mode selected for this refresh.',
    };
  }
  if (envMode === 'rss-only') {
    return {
      effectiveMode: 'rss-only',
      rssOnlyReason: 'NEWS_MODE is set to rss-only in environment configuration.',
    };
  }
  if (settings.newsMode === 'rss-only') {
    return {
      effectiveMode: 'rss-only',
      rssOnlyReason: 'News engine is configured to RSS-only mode in settings.',
    };
  }
  if (budget.exhausted || settings.dailyGroundedBudget <= 0) {
    return {
      effectiveMode: 'rss-only',
      rssOnlyReason: `Daily grounded search budget exhausted (${budget.used}/${budget.limit} used today IST). Using free RSS/API feeds.`,
    };
  }

  return {
    effectiveMode: 'ai-grounded',
    rssOnlyReason: null,
  };
}

export async function getGroundedBudgetStatus(
  limit: number,
  now: Date = new Date(),
): Promise<GroundedBudgetStatus> {
  const dateIst = getIstDateKey(now);
  const redis = getRedis();
  const raw = await redis.get<number | string>(CACHE_KEYS.newsGroundedBudget(dateIst));
  const used = Math.max(0, Number(raw ?? 0) || 0);
  const safeLimit = Math.max(0, limit);
  const remaining = Math.max(0, safeLimit - used);
  return {
    dateIst,
    used,
    limit: safeLimit,
    remaining,
    exhausted: remaining <= 0,
  };
}

async function consumeGroundedBudget(
  limit: number,
  now: Date = new Date(),
): Promise<{ consumed: boolean; budget: GroundedBudgetStatus }> {
  const current = await getGroundedBudgetStatus(limit, now);
  if (current.exhausted) {
    return { consumed: false, budget: current };
  }

  const redis = getRedis();
  const key = CACHE_KEYS.newsGroundedBudget(current.dateIst);
  const nextUsed = await redis.incr(key);
  if (nextUsed === 1) {
    await redis.expire(key, NEWS_BUDGET_TTL_SECONDS);
  }

  const remaining = Math.max(0, limit - nextUsed);
  return {
    consumed: nextUsed <= limit,
    budget: {
      dateIst: current.dateIst,
      used: nextUsed,
      limit,
      remaining,
      exhausted: remaining <= 0,
    },
  };
}

async function getStoredProviderMap(): Promise<Partial<Record<NewsCategory, string>>> {
  const redis = getRedis();
  const raw = await redis.get<Record<string, string> | string>(CACHE_KEYS.newsProviderMap());
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Partial<Record<NewsCategory, string>>;
    } catch {
      return {};
    }
  }
  return raw as Partial<Record<NewsCategory, string>>;
}

async function saveStoredProviderMap(
  map: Partial<Record<NewsCategory, string>>,
): Promise<void> {
  const redis = getRedis();
  await redis.set(CACHE_KEYS.newsProviderMap(), JSON.stringify(map), {
    ex: NEWS_CACHE_TTL_SECONDS * 2,
  });
}

async function getLastFetchedAt(): Promise<string | null> {
  const redis = getRedis();
  const value = await redis.get<string>(CACHE_KEYS.newsLastFetched());
  return typeof value === 'string' && value.length > 0 ? value : null;
}

async function setLastFetchedAt(iso: string): Promise<void> {
  const redis = getRedis();
  await redis.set(CACHE_KEYS.newsLastFetched(), iso, { ex: NEWS_CACHE_TTL_SECONDS * 2 });
}

/**
 * Verifies, resolves redirects safely, filters stale/blocked/invalid-URL candidates,
 * scores relevance, and normalizes into UpsertNewsIdeaInput records.
 */
export async function processAndVerifyCandidates(params: {
  candidates: NewsCandidateInput[];
  category: NewsCategory;
  maxAgeDays: number;
  blockedDomains: string[];
  skillKeywords: string[];
  targets: TargetRecord[];
  userKeywords: string[];
  itemsPerCategory: number;
  now: Date;
  deps?: NewsServiceDeps;
}): Promise<UpsertNewsIdeaInput[]> {
  const {
    candidates,
    category,
    maxAgeDays,
    blockedDomains,
    skillKeywords,
    targets,
    userKeywords,
    itemsPerCategory,
    now,
    deps,
  } = params;

  const targetCompanyNames = targets.map((t) => t.company);
  const targetRoles = targets.flatMap((t) => t.rolesOfInterest);
  const nowIso = now.toISOString();

  const pageHeadFn =
    deps?.fetchPageHead ??
    ((url: string) =>
      fetchPageHeadSafe(url, {
        fetchImpl: deps?.fetchImpl,
        dnsLookup: deps?.dnsLookup,
        skipDns: deps?.skipDns,
      }));

  const verifiedResults = await Promise.all(
    candidates.map(async (candidate): Promise<UpsertNewsIdeaInput | null> => {
      // 1. Discard any item without a valid public http(s) URL
      const syncCheck = isSafePublicNewsUrlSync(candidate.sourceUrl);
      if (!syncCheck.safe) {
        return null;
      }

      // 2. Reject stale items outside configured age window
      if (!isWithinAgeWindow(candidate.publishedAt, maxAgeDays, now, false)) {
        return null;
      }

      // 3. Reject blocked domains prior to outbound network call
      const initialDomain = extractDomain(candidate.sourceUrl);
      if (isDomainBlocked(initialDomain, blockedDomains)) {
        return null;
      }

      // 4. SSRF-safe redirect resolution & page <title> check
      const head = await pageHeadFn(candidate.sourceUrl);
      const finalUrl = head.finalUrl && isSafePublicNewsUrlSync(head.finalUrl).safe
        ? head.finalUrl
        : candidate.sourceUrl;
      const domain = head.domain || extractDomain(finalUrl);

      if (!domain || isDomainBlocked(domain, blockedDomains)) {
        return null;
      }

      // Verified ONLY if page loaded cleanly AND page title shares meaningful words with item title
      const verified = Boolean(head.ok && hasMeaningfulTitleOverlap(candidate.title, head.title));

      const summary = truncateWords(candidate.summary || head.description || candidate.title, NEWS_SUMMARY_MAX_WORDS);
      const score = scoreNewsItem({
        title: candidate.title,
        summary,
        whyItMatters: candidate.whyItMatters,
        domain,
        publishedAt: candidate.publishedAt,
        verified,
        maxAgeDays,
        skillKeywords,
        targetCompanyNames,
        targetRoles,
        userKeywords,
        aiRelevanceHint: candidate.aiRelevanceHint,
        now,
      });

      return {
        urlHash: computeUrlHash(finalUrl),
        sourceType: candidate.sourceType,
        title: candidate.title.trim(),
        summary,
        sourceName: candidate.sourceName.trim() || domain,
        sourceUrl: candidate.sourceUrl.trim(),
        finalUrl,
        domain,
        publishedAt: candidate.publishedAt,
        category,
        whyItMatters: candidate.whyItMatters.trim(),
        postAngle: candidate.postAngle.trim(),
        score,
        verified,
        provider: candidate.provider,
        fetchedAt: nowIso,
        companyId: candidate.companyId ?? null,
        companyName: candidate.companyName ?? null,
        groundingQueries: candidate.groundingQueries ?? [],
      };
    }),
  );

  const nonNull = verifiedResults.filter((item): item is UpsertNewsIdeaInput => item !== null);
  const deduped = deduplicateNewsItems(nonNull);

  return deduped
    .sort((a, b) => b.score - a.score)
    .slice(0, itemsPerCategory);
}

export const newsService = {
  async getNewsFeed(
    filter: NewsQueryFilterInput,
    deps?: NewsServiceDeps,
  ): Promise<NewsFeedResponseData> {
    const now = deps?.now ? deps.now() : new Date();
    const [{ items, counts }, settings, providersByCategory, lastFetchedAt] = await Promise.all([
      newsRepository.listNewsItems(filter),
      newsRepository.getSettings(),
      getStoredProviderMap(),
      getLastFetchedAt(),
    ]);

    const budget = await getGroundedBudgetStatus(settings.dailyGroundedBudget, now);
    const { effectiveMode, rssOnlyReason } = resolveEffectiveNewsMode(
      settings,
      budget,
      deps?.envNewsMode,
    );

    const latestItemFetch = items[0]?.fetchedAt ?? null;

    return {
      items,
      counts,
      settings,
      effectiveMode,
      rssOnlyReason,
      budget,
      lastFetchedAt: lastFetchedAt ?? latestItemFetch,
      providersByCategory,
    };
  },

  async updateSettings(patch: NewsSettingsPatchInput): Promise<NewsEngineSettings> {
    return newsRepository.updateSettings(patch);
  },

  async patchNewsItem(id: string, patch: NewsItemPatchInput): Promise<{
    item: NewsIdeaRecord;
    blockedDomain?: string;
  }> {
    const existing = await newsRepository.findById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'News item not found.', 404);
    }

    let blockedDomain: string | undefined;
    if (patch.blockDomain && existing.domain) {
      await newsRepository.addBlockedDomain(existing.domain);
      blockedDomain = existing.domain;
    }

    const updated = await newsRepository.patchItem(id, {
      ...patch,
      ...(patch.blockDomain ? { dismissed: true } : {}),
    });

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'News item not found.', 404);
    }

    return { item: updated, blockedDomain };
  },

  /**
   * Executes the 3-layer AI News Engine refresh across selected or enabled categories,
   * honoring Redis 12h per-category caching, IST daily grounded quota, and optional time budgets.
   */
  async refreshNews(
    input: NewsRefreshRequestInput,
    deps?: NewsServiceDeps,
    timeBudgetMs?: number,
  ): Promise<NewsRefreshSummary> {
    const startedAt = Date.now();
    const now = deps?.now ? deps.now() : new Date();
    const redis = getRedis();

    const [settings, relevanceCtx, providerMap] = await Promise.all([
      newsRepository.getSettings(),
      newsRepository.loadRelevanceContext(),
      getStoredProviderMap(),
    ]);

    const requestedCategories: NewsCategory[] =
      input.categories && input.categories.length > 0
        ? input.categories
        : settings.enabledCategories;

    const refreshedCategories: NewsCategory[] = [];
    const skippedCategories: NewsCategory[] = [];
    let totalInserted = 0;
    let totalProcessed = 0;

    const rssFetchFn = deps?.rssFetcher ?? fetchLayer2RssAndFreeNews;
    const grokFetchFn = deps?.grokFetcher ?? fetchGrokLiveSearchNews;

    for (const category of requestedCategories) {
      if (typeof timeBudgetMs === 'number' && Date.now() - startedAt >= timeBudgetMs) {
        skippedCategories.push(category);
        continue;
      }

      // Check 12-hour category cache unless forced refresh
      if (!input.force) {
        const cached = await redis.get<string>(CACHE_KEYS.newsCategoryCache(category));
        if (cached) {
          skippedCategories.push(category);
          continue;
        }
      }

      if (category === 'celebration') {
        const celebrationItems = await buildCelebrationNewsItems(now, deps?.skipCelebrationAi);
        const upsert = await newsRepository.upsertNewsItems(celebrationItems);
        totalInserted += upsert.inserted;
        totalProcessed += celebrationItems.length;
        providerMap[category] = 'builtin-calendar';
        refreshedCategories.push(category);
        await redis.set(CACHE_KEYS.newsCategoryCache(category), now.toISOString(), {
          ex: NEWS_CACHE_TTL_SECONDS,
        });
        continue;
      }

      const maxAgeDays =
        category === 'target-companies'
          ? settings.companyMaxAgeDays
          : settings.maxAgeDays;

      const budgetBefore = await getGroundedBudgetStatus(settings.dailyGroundedBudget, now);
      const modeCheck = resolveEffectiveNewsMode(
        settings,
        budgetBefore,
        deps?.envNewsMode,
        input.modeOverride,
      );

      const rawCandidates: NewsCandidateInput[] = [];
      let usedProviderLabel = '';
      let needLayer2Fallback = modeCheck.effectiveMode === 'rss-only';

      // LAYER 1: Gemini Google Search Grounding (primary)
      if (
        modeCheck.effectiveMode === 'ai-grounded' &&
        NEWS_CATEGORY_DEFINITIONS[category].usesGroundedSearch
      ) {
        const companyBatches: TargetRecord[][] =
          category === 'target-companies'
            ? chunkArray(relevanceCtx.targets, NEWS_TARGET_BATCH_SIZE)
            : [[]];

        let groundedRateLimited = false;

        for (const batch of companyBatches) {
          if (category === 'target-companies' && batch.length === 0) {
            break;
          }
          const consumed = await consumeGroundedBudget(settings.dailyGroundedBudget, now);
          if (!consumed.consumed) {
            needLayer2Fallback = true;
            break;
          }

          const grounded = await fetchGeminiGroundedNews(
            {
              category,
              maxItems: settings.itemsPerCategory,
              maxAgeDays,
              regions: settings.regions,
              keywords: settings.keywords,
              companyNames: batch.map((t) => t.company),
            },
            { caller: deps?.groundedCaller },
          );

          if (grounded.rateLimited) {
            groundedRateLimited = true;
            needLayer2Fallback = true;
            break;
          }

          if (grounded.items.length > 0) {
            usedProviderLabel = grounded.providerLabel;
            for (const item of grounded.items) {
              const matchedTarget =
                category === 'target-companies'
                  ? batch.find(
                      (t) =>
                        item.title.toLowerCase().includes(t.company.toLowerCase()) ||
                        item.summary.toLowerCase().includes(t.company.toLowerCase()),
                    )
                  : undefined;

              rawCandidates.push({
                sourceType: category === 'target-companies' ? 'company' : 'ai-grounded',
                title: item.title,
                summary: item.summary,
                sourceName: item.sourceName,
                sourceUrl: item.sourceUrl,
                publishedAt: item.publishedAt ?? now.toISOString(),
                whyItMatters: item.whyItMatters,
                postAngle: item.postAngle,
                provider: grounded.providerLabel,
                companyId: matchedTarget?.id ?? null,
                companyName: matchedTarget?.company ?? null,
                groundingQueries: grounded.webSearchQueries,
              });
            }
          }
        }

        // Verify Layer 1 candidates first to know if Layer 2 fallback is needed
        const verifiedLayer1 = await processAndVerifyCandidates({
          candidates: rawCandidates,
          category,
          maxAgeDays,
          blockedDomains: settings.blockedDomains,
          skillKeywords: relevanceCtx.skillKeywords,
          targets: relevanceCtx.targets,
          userKeywords: settings.keywords,
          itemsPerCategory: settings.itemsPerCategory,
          now,
          deps,
        });

        const verifiedCount = verifiedLayer1.filter((i) => i.verified).length;
        if (groundedRateLimited || verifiedCount < NEWS_MIN_VERIFIED_BEFORE_FALLBACK) {
          needLayer2Fallback = true;
        }
      }

      // LAYER 2: Zero-key RSS / Google News RSS / HN / dev.to + AI ranking fallback
      if (needLayer2Fallback) {
        const layer2 = await rssFetchFn({
          category,
          maxAgeDays,
          keywords: settings.keywords,
          blockedDomains: settings.blockedDomains,
          extraRssFeeds: settings.extraRssFeeds,
          targets: relevanceCtx.targets,
          now,
          deps: deps?.rssDeps ?? {
            fetchImpl: deps?.fetchImpl,
            dnsLookup: deps?.dnsLookup,
            skipDns: deps?.skipDns,
          },
        });

        if (layer2.items.length > 0) {
          usedProviderLabel = usedProviderLabel
            ? `${usedProviderLabel} + ${layer2.providerLabel}`
            : layer2.providerLabel;
          for (const item of layer2.items) {
            rawCandidates.push({
              sourceType: item.sourceType,
              title: item.title,
              summary: item.summary,
              sourceName: item.sourceName,
              sourceUrl: item.sourceUrl,
              publishedAt: item.publishedAt,
              whyItMatters: item.whyItMatters,
              postAngle: item.postAngle,
              provider: layer2.providerLabel,
              aiRelevanceHint: item.aiRelevanceHint,
              companyId: item.companyId ?? null,
              companyName: item.companyName ?? null,
            });
          }
        } else if (!usedProviderLabel) {
          usedProviderLabel = layer2.providerLabel;
        }
      }

      // LAYER 3: Optional Grok live search (only when explicitly enabled in settings)
      if (
        settings.useGrokSearch &&
        rawCandidates.length < settings.itemsPerCategory &&
        category !== 'target-companies'
      ) {
        const grok = await grokFetchFn({
          category,
          maxItems: Math.max(1, settings.itemsPerCategory - rawCandidates.length),
          maxAgeDays,
          regions: settings.regions,
          keywords: settings.keywords,
        });
        if (grok.items.length > 0) {
          usedProviderLabel = usedProviderLabel
            ? `${usedProviderLabel} + ${grok.providerLabel}`
            : grok.providerLabel;
          for (const item of grok.items) {
            rawCandidates.push({
              sourceType: 'ai-grounded',
              title: item.title,
              summary: item.summary,
              sourceName: item.sourceName,
              sourceUrl: item.sourceUrl,
              publishedAt: item.publishedAt ?? now.toISOString(),
              whyItMatters: item.whyItMatters,
              postAngle: item.postAngle,
              provider: grok.providerLabel,
            });
          }
        }
      }

      const finalItems = await processAndVerifyCandidates({
        candidates: rawCandidates,
        category,
        maxAgeDays,
        blockedDomains: settings.blockedDomains,
        skillKeywords: relevanceCtx.skillKeywords,
        targets: relevanceCtx.targets,
        userKeywords: settings.keywords,
        itemsPerCategory: settings.itemsPerCategory,
        now,
        deps,
      });

      if (finalItems.length > 0) {
        const upsert = await newsRepository.upsertNewsItems(finalItems);
        totalInserted += upsert.inserted;
        totalProcessed += finalItems.length;
      }

      providerMap[category] = usedProviderLabel || 'rss-free';
      refreshedCategories.push(category);

      await redis.set(CACHE_KEYS.newsCategoryCache(category), now.toISOString(), {
        ex: NEWS_CACHE_TTL_SECONDS,
      });
    }

    await Promise.all([
      saveStoredProviderMap(providerMap),
      setLastFetchedAt(now.toISOString()),
    ]);

    const finalBudget = await getGroundedBudgetStatus(settings.dailyGroundedBudget, now);
    const finalMode = resolveEffectiveNewsMode(
      settings,
      finalBudget,
      deps?.envNewsMode,
      input.modeOverride,
    );

    logger.info('AI News Engine refresh complete', {
      refreshedCategories,
      skippedCategories,
      inserted: totalInserted,
      totalProcessed,
      effectiveMode: finalMode.effectiveMode,
    });

    return {
      refreshedCategories,
      skippedCategories,
      inserted: totalInserted,
      totalProcessed,
      effectiveMode: finalMode.effectiveMode,
      rssOnlyReason: finalMode.rssOnlyReason,
      budget: finalBudget,
      providersByCategory: providerMap,
      durationMs: Date.now() - startedAt,
    };
  },

  /**
   * Daily cron entry point (task: 'linkedin-ideas') bounded by a strict time budget
   * (default 25s). Uses a Redis category cursor so any categories skipped due to the
   * time budget automatically run first on the next invocation.
   */
  async runDailyNewsCron(
    timeBudgetMs = NEWS_CRON_TIME_BUDGET_MS,
    deps?: NewsServiceDeps,
  ): Promise<NewsRefreshSummary> {
    const redis = getRedis();
    const settings = await newsRepository.getSettings();
    const enabled = settings.enabledCategories.length > 0
      ? settings.enabledCategories
      : [...NEWS_CATEGORIES];

    const rawCursor = await redis.get<number | string>(CACHE_KEYS.newsCronCursor());
    const startIdx = Math.max(0, Number(rawCursor ?? 0) || 0) % enabled.length;
    const orderedCategories = [
      ...enabled.slice(startIdx),
      ...enabled.slice(0, startIdx),
    ];

    const summary = await this.refreshNews(
      { categories: orderedCategories, force: false },
      deps,
      timeBudgetMs,
    );

    const nextCursor = (startIdx + summary.refreshedCategories.length) % enabled.length;
    await redis.set(CACHE_KEYS.newsCronCursor(), String(nextCursor), {
      ex: NEWS_BUDGET_TTL_SECONDS,
    });

    return summary;
  },
};

function chunkArray<T>(list: T[], size: number): T[][] {
  if (list.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size));
  }
  return chunks;
}
