import crypto from 'node:crypto';
import { z } from 'zod';
import { getEnv, getPublicSiteUrl } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import {
  LINKEDIN_MAX_POST_CHARS,
  LINKEDIN_MAX_HASHTAGS,
  LINKEDIN_POST_TYPE_LABELS,
  LINKEDIN_SCHEDULER_DEFAULTS,
  normalizeLinkedinPostType,
  type LinkedinPostStatus,
  type LinkedinPostType,
} from '@/constants/linkedin';
import { ADMIN_ROUTES } from '@/constants/routes';
import experienceSample from '@/data/samples/experience.json';
import profileSample from '@/data/samples/profile.json';
import projectsSample from '@/data/samples/projects.json';
import skillsSample from '@/data/samples/skills.json';
import { generate } from '@/lib/ai';
import { invalidateCalendarCache } from '@/lib/calendar/cache';
import { getCurrentTokenVersion, sanitizeErrorMessage } from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import {
  deleteLinkedinPost,
  formatLinkedinPostText,
  listRecentLinkedinPosts,
  publishLinkedinPost,
  uploadImageAssetToLinkedin,
  type PublishLinkedinPostParams,
  type PublishLinkedinPostResult,
  type RecentLinkedinPostItem,
} from '@/lib/linkedin/api';
import {
  addDaysToDateKey,
  buildScheduledForIso,
  diffDateKeys,
  formatDateInTimezone,
  getDayOfMonthForDateKey,
  getIsoWeekKeyFromDateKey,
  getTodayInTimezone,
  getWeekdayForDateKey,
  getWeekdayNameForDateKey,
  resolveValidTimezone,
} from '@/lib/linkedin/timezone';
import { logger } from '@/lib/logger';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { getRedis } from '@/lib/redis';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { connectedAccountRepository } from '@/repositories/connected-account.repository';
import {
  describePlanRule,
  linkedinSchedulerRepository,
} from '@/repositories/linkedin-scheduler.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { newsRepository } from '@/repositories/news.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import { targetRepository } from '@/repositories/target.repository';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';
import { linkedinImagesService } from '@/services/linkedinImages.service';
import { newsService } from '@/services/news.service';
import { tokenService } from '@/services/token.service';
import type {
  ContentPlanRuleCreateInput,
  ContentPlanRuleRecord,
  ContentPlanRuleUpdateInput,
  DailyGenerateTaskReport,
  DailyHousekeepingTaskReport,
  DailyPublishTaskReport,
  LinkedinApprovePostInput,
  LinkedinBulkScheduleInput,
  LinkedinPostRecord,
  LinkedinRejectPostInput,
  LinkedinSchedulePostInput,
  PlanPreviewItem,
  PostSafetyEvaluation,
  ReviewQueueItem,
  ReviewQueueResponse,
  SafetyCheckItem,
  SchedulerSettingsPatchInput,
  SchedulerSettingsRecord,
  UpcomingCelebrationRecord,
} from '@/types/linkedin';
import type { NewsIdeaRecord } from '@/types/news';

export interface SchedulerActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

const SYSTEM_CRON_ACTOR: SchedulerActor = {
  email: 'cron@abhishekgarg.dev',
  ipHash: 'cron',
  userAgent: 'vercel-cron/daily-linkedin',
};

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'have',
  'your',
  'about',
  'into',
  'more',
  'what',
  'when',
  'will',
  'just',
  'been',
  'they',
  'their',
  'were',
  'here',
  'some',
  'than',
  'also',
  'very',
  'most',
]);

const AUTO_TAG_PATTERN = /(^|[\s(])@[a-zA-Z0-9_.-]{2,}/;
const HTTP_URL_PATTERN = /https?:\/\/[^\s)]+/i;

const aiSinglePostSchema = z.object({
  title: z.string().min(4).max(160),
  hook: z.string().min(4).max(400),
  body: z.string().min(40).max(2900),
  hashtags: z.array(z.string()).max(8).default([]),
  imageIdea: z.string().max(500).default(''),
});

function normalizeUrlForCompare(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '');
    return `${host}${path}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

/**
 * Computes Jaccard token overlap (0..1) for near-duplicate post topic detection.
 */
export function jaccardSimilarity(textA: string, textB: string): number {
  const setA = tokenize(textA);
  const setB = tokenize(textB);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function isNewsPostType(postType: LinkedinPostType): boolean {
  const canonical = normalizeLinkedinPostType(postType);
  return canonical === 'news';
}

function requiresSourceLink(postType: LinkedinPostType): boolean {
  const canonical = normalizeLinkedinPostType(postType);
  return canonical === 'news' || canonical === 'article-share';
}

function normalizeHashtag(tag: string): string {
  const cleaned = tag.replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, '').trim();
  return cleaned ? `#${cleaned}` : '';
}

/**
 * Evaluates all pre-flight safety & quality checks for a LinkedIn post.
 * Used both live in the Post Editor / Review Queue and right before autopilot publishing.
 */
export function evaluatePostSafety(
  post: Pick<
    LinkedinPostRecord,
    | 'id'
    | 'title'
    | 'hook'
    | 'body'
    | 'hashtags'
    | 'postType'
    | 'linkUrl'
    | 'verifiedSources'
    | 'source'
    | 'sourceIdeaId'
  >,
  settings: SchedulerSettingsRecord,
  recentPosts: Array<Pick<LinkedinPostRecord, 'id' | 'title' | 'body' | 'linkUrl'>> = [],
  linkedNewsVerified?: boolean | null,
): PostSafetyEvaluation {
  const formatted = formatLinkedinPostText(post.body, post.hashtags);
  const charCount = formatted.length;
  const cleanTags = post.hashtags.map(normalizeHashtag).filter(Boolean);
  const hashtagCount = cleanTags.length;

  const needsLink = requiresSourceLink(post.postType);
  const hasLink =
    Boolean(post.linkUrl.trim()) || HTTP_URL_PATTERN.test(post.body);

  const needsVerification =
    settings.requireVerifiedSources &&
    (isNewsPostType(post.postType) ||
      post.source?.kind === 'news-item' ||
      Boolean(post.sourceIdeaId));
  const verifiedPass = !needsVerification
    ? true
    : linkedNewsVerified !== undefined && linkedNewsVerified !== null
      ? Boolean(linkedNewsVerified && post.verifiedSources)
      : Boolean(post.verifiedSources);

  const haystack = `${post.title}\n${post.hook}\n${post.body}\n${cleanTags.join(' ')}`.toLowerCase();
  const matchedBlocked = settings.blockedWords.filter((word) => {
    const clean = word.trim().toLowerCase();
    return clean.length > 0 && haystack.includes(clean);
  });

  const hasAutoTags = AUTO_TAG_PATTERN.test(post.body);

  const normalizedOwnLink = normalizeUrlForCompare(post.linkUrl);
  const ownCorpus = `${post.title} ${post.body}`;
  let duplicateMatchId: string | null = null;
  let duplicateDetail = 'No close duplicate found in recent posts.';

  for (const other of recentPosts) {
    if (other.id === post.id) continue;
    const otherLink = normalizeUrlForCompare(other.linkUrl);
    if (normalizedOwnLink && otherLink && normalizedOwnLink === otherLink) {
      duplicateMatchId = other.id;
      duplicateDetail = `Shares the exact same link with "${other.title}".`;
      break;
    }
    const similarity = jaccardSimilarity(ownCorpus, `${other.title} ${other.body}`);
    if (similarity >= 0.62) {
      duplicateMatchId = other.id;
      duplicateDetail = `High topic overlap (${Math.round(similarity * 100)}%) with "${other.title}".`;
      break;
    }
  }

  const checks: SafetyCheckItem[] = [
    {
      id: 'source_link',
      label: 'Source link present',
      passed: !needsLink || hasLink,
      blocking: needsLink,
      detail: !needsLink
        ? 'Optional for this post type.'
        : hasLink
          ? 'Source link attached.'
          : 'News and article-share posts must include a source link.',
    },
    {
      id: 'verified_sources',
      label: 'Verified sources',
      passed: verifiedPass,
      blocking: needsVerification,
      detail: !needsVerification
        ? 'Source verification not required for this post type.'
        : verifiedPass
          ? 'Grounded in verified news source.'
          : 'Source has not passed news verification; manual review required.',
    },
    {
      id: 'no_banned_words',
      label: 'No banned words',
      passed: matchedBlocked.length === 0,
      blocking: true,
      detail:
        matchedBlocked.length === 0
          ? 'Clean of blocked hype/spam terms.'
          : `Contains blocked term(s): ${matchedBlocked.join(', ')}.`,
    },
    {
      id: 'char_limit',
      label: `Under ${LINKEDIN_MAX_POST_CHARS} chars`,
      passed: charCount > 0 && charCount <= LINKEDIN_MAX_POST_CHARS,
      blocking: true,
      detail:
        charCount === 0
          ? 'Post body is empty.'
          : charCount <= LINKEDIN_MAX_POST_CHARS
            ? `${charCount} / ${LINKEDIN_MAX_POST_CHARS} characters.`
            : `Exceeds LinkedIn limit by ${charCount - LINKEDIN_MAX_POST_CHARS} characters.`,
    },
    {
      id: 'hashtag_limit',
      label: `${LINKEDIN_MAX_HASHTAGS} hashtags max`,
      passed: hashtagCount <= LINKEDIN_MAX_HASHTAGS,
      blocking: true,
      detail:
        hashtagCount <= LINKEDIN_MAX_HASHTAGS
          ? `${hashtagCount} / ${LINKEDIN_MAX_HASHTAGS} hashtags.`
          : `Remove ${hashtagCount - LINKEDIN_MAX_HASHTAGS} hashtag(s) (max ${LINKEDIN_MAX_HASHTAGS}).`,
    },
    {
      id: 'no_auto_tags',
      label: 'No auto-tagged @mentions',
      passed: !hasAutoTags,
      blocking: true,
      detail: hasAutoTags
        ? 'Remove @mentions from post body; people should never be auto-tagged.'
        : 'No auto-tagged @mentions detected.',
    },
    {
      id: 'no_recent_duplicate',
      label: 'Not a close duplicate',
      passed: duplicateMatchId === null,
      blocking: true,
      detail: duplicateDetail,
    },
  ];

  const blockingFailures = checks
    .filter((c) => !c.passed && c.blocking)
    .map((c) => c.detail);
  const warnings = checks
    .filter((c) => !c.passed && !c.blocking)
    .map((c) => c.detail);

  return {
    passed: blockingFailures.length === 0,
    blockingFailures,
    warnings,
    checks,
    charCount,
    hashtagCount,
    duplicateMatchId,
  };
}

export interface ComputedPlanSlot {
  date: string;
  weekdayLabel: string;
  quietDateSkipped: boolean;
  suggestedSubject: string;
  celebration?: UpcomingCelebrationRecord;
}

/**
 * Pure date calculator for a `ContentPlanRule` across `[todayDateKey, todayDateKey + windowDays]`.
 * Respects recurrence (`weekly`, `monthly`, `dates`, `celebration-days`, `on-event`), `maxPerWeek`,
 * and `quietDates`.
 */
export function computePlanDatesForWindow(
  rule: ContentPlanRuleRecord,
  todayDateKey: string,
  windowDays: number,
  quietDates: string[],
  celebrations: UpcomingCelebrationRecord[] = [],
): ComputedPlanSlot[] {
  const quietSet = new Set(quietDates);
  const results: ComputedPlanSlot[] = [];
  const weekCounts = new Map<string, number>();

  const tryPush = (dateKey: string, suggestedSubject: string, celebration?: UpcomingCelebrationRecord) => {
    const isQuiet = quietSet.has(dateKey);
    if (isQuiet) {
      results.push({
        date: dateKey,
        weekdayLabel: getWeekdayNameForDateKey(dateKey),
        quietDateSkipped: true,
        suggestedSubject,
        celebration,
      });
      return;
    }

    const weekKey = getIsoWeekKeyFromDateKey(dateKey);
    const currentWeekCount = weekCounts.get(weekKey) ?? 0;
    if (currentWeekCount >= rule.maxPerWeek) {
      return;
    }
    weekCounts.set(weekKey, currentWeekCount + 1);
    results.push({
      date: dateKey,
      weekdayLabel: getWeekdayNameForDateKey(dateKey),
      quietDateSkipped: false,
      suggestedSubject,
      celebration,
    });
  };

  const hintLabel =
    rule.topicHints[0] ||
    (rule.category ? `${rule.category} ${LINKEDIN_POST_TYPE_LABELS[rule.type]}` : LINKEDIN_POST_TYPE_LABELS[rule.type]);

  if (rule.recurrence.kind === 'celebration-days') {
    const endDateKey = addDaysToDateKey(todayDateKey, windowDays);
    for (const cel of celebrations) {
      if (cel.date >= todayDateKey && cel.date <= endDateKey) {
        tryPush(cel.date, `${cel.title}: ${cel.summary.slice(0, 90)}`, cel);
      }
    }
    return results;
  }

  if (rule.recurrence.kind === 'dates') {
    const endDateKey = addDaysToDateKey(todayDateKey, windowDays);
    const sorted = [...new Set(rule.recurrence.dates)].sort();
    for (const dateKey of sorted) {
      if (dateKey >= todayDateKey && dateKey <= endDateKey) {
        tryPush(dateKey, hintLabel);
      }
    }
    return results;
  }

  if (rule.recurrence.kind === 'on-event') {
    // Picks the next non-quiet date within leadDays for event-driven portfolio updates
    const lead = Math.min(windowDays, Math.max(0, rule.leadDays));
    for (let offset = 0; offset <= lead; offset += 1) {
      const candidate = addDaysToDateKey(todayDateKey, offset);
      if (!quietSet.has(candidate)) {
        tryPush(candidate, `Portfolio activity: ${hintLabel}`);
        break;
      }
    }
    return results;
  }

  for (let offset = 0; offset <= windowDays; offset += 1) {
    const dateKey = addDaysToDateKey(todayDateKey, offset);
    if (rule.recurrence.kind === 'weekly') {
      const weekday = getWeekdayForDateKey(dateKey);
      if (rule.recurrence.weekdays.includes(weekday)) {
        tryPush(dateKey, hintLabel);
      }
    } else if (rule.recurrence.kind === 'monthly') {
      const dom = getDayOfMonthForDateKey(dateKey);
      if (rule.recurrence.dayOfMonth && dom === rule.recurrence.dayOfMonth) {
        tryPush(dateKey, hintLabel);
      }
    }
  }

  return results;
}

function isAuthError(err: unknown): boolean {
  if (err instanceof AppError && err.statusCode === 401) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /401|invalid_grant|expired|revoked|unauthorized|needs reconnect/i.test(msg);
}

function isTimeoutUnknownOutcomeError(err: unknown): boolean {
  if (err instanceof AppError && err.statusCode === 504) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /timed out|timeout|unknown outcome|ECONNRESET|ETIMEDOUT|AbortError/i.test(msg);
}

function isTransientRetryableError(err: unknown): boolean {
  if (err instanceof AppError) {
    return err.statusCode === 429 || err.statusCode >= 500;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /429|rate limit|500|502|503|504|temporarily unavailable/i.test(msg);
}

function nextNonQuietDate(dateKey: string, quietDates: string[]): string {
  const quietSet = new Set(quietDates);
  let cursor = addDaysToDateKey(dateKey, 1);
  for (let i = 0; i < 30; i += 1) {
    if (!quietSet.has(cursor)) return cursor;
    cursor = addDaysToDateKey(cursor, 1);
  }
  return cursor;
}

export interface LinkedinSchedulerDeps {
  postRepo: typeof linkedinRepository;
  schedulerRepo: typeof linkedinSchedulerRepository;
  newsRepo: typeof newsRepository;
  targetRepo: typeof targetRepository;
  accountRepo: typeof connectedAccountRepository;
  notificationRepo: typeof notificationRepository;
  auditRepo: typeof auditLogRepository;
  redis: ReturnType<typeof getRedis>;
  now: () => Date;
  callWithAccount: <T>(
    accountId: string,
    fn: (accessToken: string) => Promise<T>,
  ) => Promise<T>;
  publishApi: (params: PublishLinkedinPostParams) => Promise<PublishLinkedinPostResult>;
  listRecentApi: (params: {
    accessToken: string;
    authorUrn: string;
    count?: number;
  }) => Promise<RecentLinkedinPostItem[]>;
  deleteApi: (params: {
    accessToken: string;
    postUrn: string;
  }) => Promise<{ deleted: boolean; reason?: string }>;
  generateAiPost: (params: {
    prompt: string;
    system: string;
  }) => Promise<{
    data: z.infer<typeof aiSinglePostSchema>;
    provider: string;
    modelName: string;
  }>;
  sendEmail: (params: {
    to: string;
    subject: string;
    template: 'linkedin-daily-report' | 'post-blocked';
    data: Record<string, unknown>;
  }) => Promise<boolean>;
  getCelebrations: (
    windowDays: number,
    refDate: Date,
  ) => UpcomingCelebrationRecord[] | Promise<UpcomingCelebrationRecord[]>;
  assertCelebrationVerified: (
    celebrationKey: string,
    year: number,
  ) => Promise<{ ok: boolean; reason?: string }>;
  uploadImageApi: (params: {
    accessToken: string;
    authorUrn: string;
    imageUrl: string;
  }) => Promise<{ imageUrn: string }>;
  generateImagePromptsForPost: (postId: string) => Promise<void>;
  sendMissingImageAlerts: () => Promise<number>;
  refreshNewsIfStale: (budgetMs: number) => Promise<boolean>;
}

export interface ScheduleValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  autopilotAllowed: boolean;
  postsOnTargetDate: number;
  postsInTargetWeek: number;
  timezone: string;
}

export class LinkedinSchedulerService {
  private readonly deps: LinkedinSchedulerDeps;

  constructor(overrides?: Partial<LinkedinSchedulerDeps>) {
    this.deps = {
      postRepo: overrides?.postRepo ?? linkedinRepository,
      schedulerRepo: overrides?.schedulerRepo ?? linkedinSchedulerRepository,
      newsRepo: overrides?.newsRepo ?? newsRepository,
      targetRepo: overrides?.targetRepo ?? targetRepository,
      accountRepo: overrides?.accountRepo ?? connectedAccountRepository,
      notificationRepo: overrides?.notificationRepo ?? notificationRepository,
      auditRepo: overrides?.auditRepo ?? auditLogRepository,
      redis: overrides?.redis ?? getRedis(),
      now: overrides?.now ?? (() => new Date()),
      callWithAccount:
        overrides?.callWithAccount ??
        ((accountId, fn) => tokenService.callWithAccount(accountId, fn)),
      publishApi: overrides?.publishApi ?? publishLinkedinPost,
      listRecentApi: overrides?.listRecentApi ?? listRecentLinkedinPosts,
      deleteApi: overrides?.deleteApi ?? deleteLinkedinPost,
      generateAiPost:
        overrides?.generateAiPost ??
        (async ({ prompt, system }) => {
          const result = await generate({
            task: 'linkedin-post',
            system,
            prompt,
            json: aiSinglePostSchema,
          });
          if (!result.data) {
            throw new AppError(
              ERROR_CODES.AI_ERROR,
              'AI did not return structured LinkedIn post data.',
              502,
            );
          }
          return {
            data: result.data,
            provider: result.provider,
            modelName: result.modelName,
          };
        }),
      sendEmail:
        overrides?.sendEmail ??
        (async (params) => {
          if (!isMailerConfigured()) return false;
          await sendMail(params);
          return true;
        }),
      getCelebrations:
        overrides?.getCelebrations ??
        ((windowDays, refDate) =>
          celebrationVerifyService.getUpcomingPostableCelebrations(windowDays, refDate)),
      assertCelebrationVerified:
        overrides?.assertCelebrationVerified ??
        (async (celebrationKey, year) => {
          const check = await celebrationVerifyService.assertCelebrationDateVerified(
            celebrationKey,
            year,
          );
          return { ok: check.allowed, reason: check.reason };
        }),
      uploadImageApi:
        overrides?.uploadImageApi ??
        (async ({ accessToken, authorUrn, imageUrl }) => {
          const imageUrn = await uploadImageAssetToLinkedin({
            accessToken,
            authorUrn,
            mediaUrl: imageUrl,
          });
          return { imageUrn };
        }),
      generateImagePromptsForPost:
        overrides?.generateImagePromptsForPost ??
        (async (postId: string) => {
          await linkedinImagesService.generateImagePrompts(postId).catch(() => undefined);
        }),
      sendMissingImageAlerts:
        overrides?.sendMissingImageAlerts ??
        (async () => {
          const res = await linkedinImagesService
            .sendUpcomingMissingImageAlerts()
            .catch(() => ({ alertsSent: 0, items: [] as string[] }));
          return res.alertsSent;
        }),
      refreshNewsIfStale:
        overrides?.refreshNewsIfStale ??
        (async (budgetMs) => {
          await newsService.runDailyNewsCron(budgetMs);
          return true;
        }),
    };
  }

  async getSettings(): Promise<SchedulerSettingsRecord> {
    return this.deps.schedulerRepo.getSettings();
  }

  async updateSettings(
    patch: SchedulerSettingsPatchInput,
    actor: SchedulerActor,
  ): Promise<SchedulerSettingsRecord> {
    if (patch.timezone) {
      // Ensure valid IANA timezone
      const resolved = resolveValidTimezone(patch.timezone);
      if (resolved !== patch.timezone) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Invalid IANA timezone "${patch.timezone}". Use a valid identifier like Asia/Kolkata or America/New_York.`,
          400,
        );
      }
    }

    const updated = await this.deps.schedulerRepo.updateSettings(patch);

    if (typeof patch.approvalRequiredDefault === 'boolean') {
      await this.deps.postRepo
        .updateSettings({ approvalRequired: patch.approvalRequiredDefault })
        .catch(() => undefined);
    }

    await this.deps.auditRepo.record({
      action: 'linkedin.scheduler.settings',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated LinkedIn scheduler settings (killSwitch=${updated.globalKillSwitch}, tz=${updated.timezone}, max/day=${updated.maxPostsPerDay})`,
    });

    return updated;
  }

  async validateSchedule(params: {
    postId?: string;
    scheduledDate: string;
    autopilot?: boolean;
    postType?: LinkedinPostType;
    title?: string;
    body?: string;
    linkUrl?: string;
  }): Promise<ScheduleValidationResult> {
    const settings = await this.deps.schedulerRepo.getSettings();
    const tz = resolveValidTimezone(settings.timezone);
    const todayDate = getTodayInTimezone(this.deps.now(), tz);

    const errors: string[] = [];
    const warnings: string[] = [];

    if (params.scheduledDate < todayDate) {
      errors.push(`Scheduled date (${params.scheduledDate}) cannot be in the past (today in ${tz} is ${todayDate}).`);
    }

    if (settings.quietDates.includes(params.scheduledDate)) {
      errors.push(`${params.scheduledDate} is marked as a quiet date in Scheduler Settings.`);
    }

    const allPosts = await this.deps.postRepo.listPosts();
    const activeScheduled = allPosts.filter(
      (p) =>
        p.id !== params.postId &&
        (p.status === 'scheduled' || p.status === 'approved' || p.status === 'posted'),
    );

    const postsOnTargetDate = activeScheduled.filter((p) => {
      if (p.scheduledDate === params.scheduledDate) return true;
      if (p.status === 'posted' && (p.publishedAt || p.postedAt)) {
        const dt = new Date(p.publishedAt || p.postedAt || '');
        if (!Number.isNaN(dt.getTime())) {
          return formatDateInTimezone(dt, tz) === params.scheduledDate;
        }
      }
      return false;
    }).length;

    if (postsOnTargetDate >= settings.maxPostsPerDay) {
      errors.push(
        `Daily cap reached (${postsOnTargetDate}/${settings.maxPostsPerDay} posts already scheduled or posted on ${params.scheduledDate}).`,
      );
    }

    const targetWeekKey = getIsoWeekKeyFromDateKey(params.scheduledDate);
    const postsInTargetWeek = activeScheduled.filter((p) => {
      const dk =
        p.scheduledDate ||
        (p.publishedAt || p.postedAt
          ? formatDateInTimezone(new Date(p.publishedAt || p.postedAt || ''), tz)
          : null);
      return dk ? getIsoWeekKeyFromDateKey(dk) === targetWeekKey : false;
    }).length;

    if (postsInTargetWeek >= settings.maxPostsPerWeek) {
      warnings.push(
        `Weekly cap reached (${postsInTargetWeek}/${settings.maxPostsPerWeek} posts in week ${targetWeekKey}); daily cron may roll excess posts to the next week.`,
      );
    }

    const canonicalType = params.postType ? normalizeLinkedinPostType(params.postType) : 'insight';
    const autopilotAllowed =
      !settings.globalKillSwitch && settings.autopilotTypes.includes(canonicalType);

    if (params.autopilot && !autopilotAllowed) {
      warnings.push(
        settings.globalKillSwitch
          ? 'Global kill switch is active — autopilot is disabled.'
          : `Autopilot is not enabled for "${LINKEDIN_POST_TYPE_LABELS[canonicalType]}" posts in Scheduler Settings.`,
      );
    }

    if (params.title || params.body || params.linkUrl) {
      const thirtyDaysAgo = new Date(this.deps.now().getTime() - 30 * 86_400_000);
      const recent = await this.deps.postRepo.findRecentPostsForDuplicateCheck(thirtyDaysAgo);
      const normLink = normalizeUrlForCompare(params.linkUrl ?? '');
      const corpus = `${params.title ?? ''} ${params.body ?? ''}`;
      for (const other of recent) {
        if (other.id === params.postId) continue;
        if (normLink && normalizeUrlForCompare(other.linkUrl) === normLink) {
          warnings.push(`Duplicate link warning: "${other.title}" already uses this exact URL.`);
          break;
        }
        if (corpus.trim().length > 25 && jaccardSimilarity(corpus, `${other.title} ${other.body}`) >= 0.55) {
          warnings.push(`Close topic warning: similar to recent post "${other.title}".`);
          break;
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      autopilotAllowed,
      postsOnTargetDate,
      postsInTargetWeek,
      timezone: tz,
    };
  }

  async schedulePost(
    id: string,
    input: LinkedinSchedulePostInput,
    actor: SchedulerActor,
  ): Promise<{ post: LinkedinPostRecord; warnings: string[] }> {
    const existing = await this.deps.postRepo.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    if (existing.status === 'posted') {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Posted items cannot be rescheduled. Duplicate it instead.', 400);
    }

    const settings = await this.deps.schedulerRepo.getSettings();
    const validation = await this.validateSchedule({
      postId: id,
      scheduledDate: input.scheduledDate,
      autopilot: input.autopilot,
      postType: existing.postType,
      title: existing.title,
      body: existing.body,
      linkUrl: existing.linkUrl,
    });

    if (!validation.valid) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, validation.errors[0], 400, {
        errors: validation.errors,
      });
    }

    const thirtyDaysAgo = new Date(this.deps.now().getTime() - 30 * 86_400_000);
    const recent = await this.deps.postRepo.findRecentPostsForDuplicateCheck(thirtyDaysAgo);
    const linkedIdea = existing.sourceIdeaId
      ? await this.deps.newsRepo.findById(existing.sourceIdeaId)
      : null;
    const safety = evaluatePostSafety(existing, settings, recent, linkedIdea?.verified ?? null);

    const autopilotEffective = Boolean(input.autopilot && validation.autopilotAllowed);
    if (autopilotEffective && !safety.passed) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Cannot schedule as autopilot: ${safety.blockingFailures[0]}`,
        400,
        { failures: safety.blockingFailures },
      );
    }

    const now = this.deps.now().toISOString();
    const scheduledFor = buildScheduledForIso(
      input.scheduledDate,
      input.preferredTime ?? existing.preferredTime,
      settings.timezone,
    );

    const updated = await this.deps.postRepo.updatePost(id, {
      status: 'scheduled',
      scheduledDate: input.scheduledDate,
      preferredTime: input.preferredTime ?? existing.preferredTime ?? null,
      scheduledFor,
      autopilot: autopilotEffective,
      approved: true,
      approvedAt: now,
      approvedBy: actor.email,
      graceDays: existing.graceDays ?? settings.graceDays,
      attempts: 0,
      lastError: null,
      error: null,
    });

    await this.deps.auditRepo.record({
      action: 'linkedin.post.schedule',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Scheduled "${existing.title}" for ${input.scheduledDate} (${settings.timezone}, autopilot=${autopilotEffective})`,
    });

    await invalidateCalendarCache();
    return {
      post: updated ?? existing,
      warnings: [...validation.warnings, ...safety.warnings],
    };
  }

  async reschedulePost(
    id: string,
    input: LinkedinSchedulePostInput,
    actor: SchedulerActor,
  ): Promise<{ post: LinkedinPostRecord; warnings: string[] }> {
    return this.schedulePost(id, input, actor);
  }

  async cancelSchedule(id: string, actor: SchedulerActor): Promise<LinkedinPostRecord> {
    const existing = await this.deps.postRepo.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    if (existing.status === 'posted') {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Cannot cancel an already published post.', 400);
    }

    const updated = await this.deps.postRepo.updatePost(id, {
      status: 'draft',
      scheduledDate: null,
      scheduledFor: null,
      autopilot: false,
      lastError: null,
      error: null,
    });

    await this.deps.auditRepo.record({
      action: 'linkedin.post.schedule',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Cancelled schedule for "${existing.title}"`,
    });

    await invalidateCalendarCache();
    return updated ?? existing;
  }

  async approvePost(
    id: string,
    input: LinkedinApprovePostInput,
    actor: SchedulerActor,
  ): Promise<{ post: LinkedinPostRecord; warnings: string[] }> {
    const existing = await this.deps.postRepo.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const settings = await this.deps.schedulerRepo.getSettings();
    const tz = resolveValidTimezone(settings.timezone);
    const todayDate = getTodayInTimezone(this.deps.now(), tz);

    let targetDate = input.scheduledDate || existing.scheduledDate || addDaysToDateKey(todayDate, 1);
    if (targetDate < todayDate) {
      targetDate = todayDate;
    }
    if (settings.quietDates.includes(targetDate)) {
      targetDate = nextNonQuietDate(targetDate, settings.quietDates);
    }

    const result = await this.schedulePost(
      id,
      {
        scheduledDate: targetDate,
        preferredTime: input.preferredTime ?? existing.preferredTime,
        autopilot: input.autopilot ?? false,
        approve: true,
        allowDuplicateOverride: false,
      },
      actor,
    );

    await this.deps.auditRepo.record({
      action: 'linkedin.post.approve',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Approved "${existing.title}" for ${targetDate}`,
    });

    return result;
  }

  async rejectPost(
    id: string,
    input: LinkedinRejectPostInput,
    actor: SchedulerActor,
  ): Promise<LinkedinPostRecord> {
    const existing = await this.deps.postRepo.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const reasonText = input.reason?.trim() || 'Rejected during review';
    const updated = await this.deps.postRepo.updatePost(id, {
      status: 'rejected',
      approved: false,
      autopilot: false,
      scheduledDate: null,
      scheduledFor: null,
      notes: existing.notes ? `${existing.notes}\nRejected: ${reasonText}` : `Rejected: ${reasonText}`,
      lastError: reasonText,
      error: reasonText,
    });

    await this.deps.auditRepo.record({
      action: 'linkedin.post.reject',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Rejected "${existing.title}": ${reasonText.slice(0, 120)}`,
    });

    await invalidateCalendarCache();
    return updated ?? existing;
  }

  async regenerateAutoDraft(
    id: string,
    instruction: string,
    actor: SchedulerActor,
  ): Promise<LinkedinPostRecord> {
    const existing = await this.deps.postRepo.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }

    const prompt = [
      'Rewrite the following LinkedIn draft for Abhishek Garg (Senior AI & Full Stack Engineer).',
      `Admin revision instruction: ${instruction}`,
      '',
      `Current title: ${existing.title}`,
      `Current body:\n${existing.body}`,
      `Source link (MUST preserve if present): ${existing.linkUrl || 'None'}`,
      `Current hashtags: ${existing.hashtags.join(', ')}`,
      '',
      'STRICT RULES:',
      '- Never invent facts, benchmarks, employers, or statistics.',
      '- Keep body under 2600 characters, max 5 hashtags, NO @mentions (never auto-tag people).',
      '- Avoid hype or clickbait; clearly frame any personal opinion as perspective.',
      '- Return JSON: { "title", "hook", "body", "hashtags", "imageIdea" }.',
    ].join('\n');

    const ai = await this.deps.generateAiPost({
      system:
        'You are a pragmatic technical editor refining LinkedIn posts for a Senior AI & Full Stack Engineer. Be factual, grounded, and concise.',
      prompt,
    });

    const cleanTags = ai.data.hashtags
      .map(normalizeHashtag)
      .filter(Boolean)
      .slice(0, LINKEDIN_MAX_HASHTAGS);

    const updated = await this.deps.postRepo.updatePost(id, {
      title: ai.data.title.slice(0, 160),
      hook: ai.data.hook.slice(0, 400),
      body: ai.data.body.slice(0, 2900),
      hashtags: cleanTags,
      imageIdea: ai.data.imageIdea.slice(0, 500),
      status: existing.status === 'auto_draft' ? 'auto_draft' : 'draft',
      generationMeta: {
        provider: ai.provider,
        model: ai.modelName,
        promptVersion: 'scheduler-regen-v1',
        inputs: { instruction },
      },
      lastError: null,
      error: null,
    });

    await this.deps.auditRepo.record({
      action: 'linkedin.post.update',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Regenerated draft "${existing.title}" with instruction: ${instruction.slice(0, 90)}`,
    });

    return updated ?? existing;
  }

  async bulkScheduleDrafts(
    input: LinkedinBulkScheduleInput,
    actor: SchedulerActor,
  ): Promise<{
    scheduled: Array<{ id: string; title: string; scheduledDate: string }>;
    skipped: Array<{ id: string; reason: string }>;
  }> {
    const settings = await this.deps.schedulerRepo.getSettings();
    const tz = resolveValidTimezone(settings.timezone);
    const todayDate = getTodayInTimezone(this.deps.now(), tz);
    const startDate = input.startDate < todayDate ? todayDate : input.startDate;
    const quietSet = new Set(settings.quietDates);
    const allowedWeekdays = new Set(input.weekdays);

    const allPosts = await this.deps.postRepo.listPosts();
    const dateCounts = new Map<string, number>();
    const weekCounts = new Map<string, number>();

    for (const p of allPosts) {
      if (p.status !== 'scheduled' && p.status !== 'approved' && p.status !== 'posted') continue;
      const dk =
        p.scheduledDate ||
        (p.publishedAt || p.postedAt
          ? formatDateInTimezone(new Date(p.publishedAt || p.postedAt || ''), tz)
          : null);
      if (!dk) continue;
      dateCounts.set(dk, (dateCounts.get(dk) ?? 0) + 1);
      const wk = getIsoWeekKeyFromDateKey(dk);
      weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + 1);
    }

    const scheduled: Array<{ id: string; title: string; scheduledDate: string }> = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    let cursorDate = startDate;
    const findNextSlot = (): string | null => {
      for (let i = 0; i < 120; i += 1) {
        const candidate = addDaysToDateKey(cursorDate, i);
        const wd = getWeekdayForDateKey(candidate);
        if (!allowedWeekdays.has(wd)) continue;
        if (quietSet.has(candidate)) continue;
        const dCount = dateCounts.get(candidate) ?? 0;
        const wk = getIsoWeekKeyFromDateKey(candidate);
        const wCount = weekCounts.get(wk) ?? 0;
        if (dCount >= settings.maxPostsPerDay) continue;
        if (wCount >= settings.maxPostsPerWeek) continue;
        cursorDate = candidate;
        return candidate;
      }
      return null;
    };

    const nowIso = this.deps.now().toISOString();

    for (const postId of input.postIds) {
      const post = await this.deps.postRepo.findPostById(postId);
      if (!post) {
        skipped.push({ id: postId, reason: 'Post not found.' });
        continue;
      }
      if (post.status === 'posted' || post.status === 'publishing') {
        skipped.push({ id: postId, reason: `Post is already ${post.status}.` });
        continue;
      }
      const slot = findNextSlot();
      if (!slot) {
        skipped.push({ id: postId, reason: 'No available slot found in the next 120 days.' });
        continue;
      }

      const scheduledFor = buildScheduledForIso(slot, input.preferredTime ?? post.preferredTime, tz);
      await this.deps.postRepo.updatePost(post.id, {
        status: 'scheduled',
        scheduledDate: slot,
        preferredTime: input.preferredTime ?? post.preferredTime ?? null,
        scheduledFor,
        autopilot: false,
        approved: true,
        approvedAt: nowIso,
        approvedBy: actor.email,
        attempts: 0,
        lastError: null,
        error: null,
      });

      dateCounts.set(slot, (dateCounts.get(slot) ?? 0) + 1);
      const wk = getIsoWeekKeyFromDateKey(slot);
      weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + 1);
      scheduled.push({ id: post.id, title: post.title, scheduledDate: slot });
    }

    await this.deps.auditRepo.record({
      action: 'linkedin.post.bulk',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Bulk scheduled ${scheduled.length} post(s) starting ${startDate}`,
    });

    return { scheduled, skipped };
  }

  private async resolvePrimaryLinkedinAccount() {
    let central = await this.deps.accountRepo.findPrimaryByProvider('linkedin');
    if (!central) {
      const legacy = await this.deps.postRepo.getConnection();
      if (legacy.encryptedAccessToken && legacy.memberUrn) {
        central = await this.deps.accountRepo.upsertAccount({
          provider: 'linkedin',
          externalId: legacy.memberUrn,
          email: '',
          name: legacy.memberName || 'LinkedIn Member',
          avatar: legacy.memberAvatarUrl || '',
          scopes: legacy.scopes,
          accessTokenEnc: legacy.encryptedAccessToken,
          refreshTokenEnc: null,
          accessTokenExpiresAt: legacy.expiresAt ? new Date(legacy.expiresAt) : null,
          tokenVersion: getCurrentTokenVersion(),
          status: 'active',
        });
      }
    }
    return central;
  }

  /**
   * Publishes a post immediately (manual "Post now" button), using atomic claim + Token Manager.
   */
  async publishPostNow(id: string, actor: SchedulerActor): Promise<LinkedinPostRecord> {
    const existing = await this.deps.postRepo.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    if (existing.status === 'posted') {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'This post is already published.', 400);
    }

    const account = await this.resolvePrimaryLinkedinAccount();
    if (!account || !account.externalId) {
      throw new AppError(
        ERROR_CODES.CONFIG_MISSING,
        'LinkedIn is not connected. Connect your account in Admin → Connections.',
        400,
      );
    }
    if (account.status === 'needs_reconnect' || account.status === 'revoked') {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'LinkedIn token requires reconnect before publishing. Visit Admin → Connections.',
        401,
      );
    }

    if (existing.source?.kind === 'celebration' && existing.source.refId) {
      const targetYear = Number((existing.scheduledDate || '').slice(0, 4)) || this.deps.now().getUTCFullYear();
      const verification = await this.deps.assertCelebrationVerified(existing.source.refId, targetYear);
      if (!verification.ok) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          verification.reason || 'date not verified',
          400,
        );
      }
    }

    const attachedImageUrl =
      existing.image?.asset?.url || existing.mediaUrl || existing.media[0]?.url || '';
    const settings = await this.deps.schedulerRepo.getSettings();
    if (
      existing.image?.required &&
      !attachedImageUrl &&
      settings.missingImagePolicy !== 'post-text-only'
    ) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'This post requires an image before publishing. Attach an image or turn off "Image required".',
        400,
      );
    }

    const claimed = await this.deps.postRepo.claimPostForPublishing(id, [
      'draft',
      'auto_draft',
      'approved',
      'scheduled',
      'failed',
      'blocked',
    ]);
    if (!claimed) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        'Post is currently being published by another worker.',
        409,
      );
    }

    const commentary = formatLinkedinPostText(claimed.body, claimed.hashtags);
    const authorUrn = account.externalId;

    try {
      let imageUrn = claimed.image?.linkedinImageUrn || undefined;
      const effectiveMediaUrl =
        claimed.image?.asset?.url || claimed.mediaUrl || claimed.media[0]?.url || undefined;
      const effectiveMediaAlt =
        claimed.image?.altText || claimed.mediaAlt || claimed.media[0]?.alt || undefined;

      if (effectiveMediaUrl && !imageUrn) {
        const uploaded = await this.deps.callWithAccount(account.id, (accessToken) =>
          this.deps.uploadImageApi({
            accessToken,
            authorUrn,
            imageUrl: effectiveMediaUrl,
          }),
        );
        imageUrn = uploaded.imageUrn;
        await this.deps.postRepo.updatePost(id, {
          image: {
            required: claimed.image?.required ?? false,
            prompts: claimed.image?.prompts ?? [],
            selectedPromptIndex: claimed.image?.selectedPromptIndex ?? 0,
            asset: claimed.image?.asset ?? null,
            altText: claimed.image?.altText ?? effectiveMediaAlt ?? '',
            uploadError: null,
            linkedinImageUrn: imageUrn,
            status: 'uploaded',
          },
        });
      }

      const result = await this.deps.callWithAccount(account.id, (accessToken) =>
        this.deps.publishApi({
          accessToken,
          authorUrn,
          commentary,
          imageUrn,
          mediaUrl: imageUrn ? undefined : effectiveMediaUrl,
          mediaAlt: effectiveMediaAlt,
          linkUrl: claimed.linkUrl || undefined,
          linkTitle: claimed.linkTitle || undefined,
          linkDescription: claimed.linkDescription || undefined,
        }),
      );

      const nowIso = this.deps.now().toISOString();
      const updated = await this.deps.postRepo.updatePost(id, {
        status: 'posted',
        approved: true,
        approvedAt: claimed.approvedAt ?? nowIso,
        approvedBy: claimed.approvedBy ?? actor.email,
        publishedAt: nowIso,
        postedAt: nowIso,
        linkedinUrn: result.postUrn,
        linkedinPostUrn: result.postUrn,
        linkedinUrl: result.postedUrl,
        postedUrl: result.postedUrl,
        attempts: claimed.attempts + 1,
        lastError: null,
        error: null,
      });

      await this.deps.auditRepo.record({
        action: 'linkedin.post.publish',
        outcome: 'success',
        actorEmail: actor.email,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Published LinkedIn post "${claimed.title}" (${result.postUrn})`,
      });

      return updated ?? claimed;
    } catch (err) {
      const msg = sanitizeErrorMessage(err instanceof Error ? err.message : 'LinkedIn publish failed');
      const nextStatus: LinkedinPostStatus = isAuthError(err) ? 'blocked' : 'failed';
      await this.deps.postRepo.updatePost(id, {
        status: nextStatus,
        attempts: claimed.attempts + 1,
        lastError: msg.slice(0, 580),
        error: msg.slice(0, 580),
      });

      await this.deps.auditRepo.record({
        action: 'linkedin.post.publish',
        outcome: 'failure',
        actorEmail: actor.email,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: msg.slice(0, 190),
      });

      throw err;
    }
  }

  /**
   * Attempts to undo/delete a recently posted LinkedIn update via API, falling back to returning
   * the direct LinkedIn URL for manual deletion if API scopes do not permit DELETE.
   */
  async undoLastPosted(
    id: string,
    actor: SchedulerActor,
  ): Promise<{
    post: LinkedinPostRecord;
    deletedOnLinkedin: boolean;
    manualDeleteUrl: string | null;
    reason?: string;
  }> {
    const target =
      id === 'last'
        ? await this.deps.postRepo.findLastPostedPost()
        : await this.deps.postRepo.findPostById(id);

    if (!target || target.status !== 'posted') {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'No published LinkedIn post found to undo.', 404);
    }

    const postUrn = target.linkedinUrn || target.linkedinPostUrn;
    const manualDeleteUrl =
      target.linkedinUrl ||
      target.postedUrl ||
      (postUrn ? `https://www.linkedin.com/feed/update/${encodeURIComponent(postUrn)}/` : 'https://www.linkedin.com/feed/');

    const account = await this.resolvePrimaryLinkedinAccount();
    let deleteResult: { deleted: boolean; reason?: string } = {
      deleted: false,
      reason: 'LinkedIn account or post URN unavailable; delete directly on LinkedIn.',
    };

    if (account && postUrn && account.status !== 'needs_reconnect' && account.status !== 'revoked') {
      try {
        deleteResult = await this.deps.callWithAccount(account.id, (accessToken) =>
          this.deps.deleteApi({ accessToken, postUrn }),
        );
      } catch (err) {
        deleteResult = {
          deleted: false,
          reason: sanitizeErrorMessage(err instanceof Error ? err.message : 'Delete request failed.'),
        };
      }
    }

    let updated = target;
    if (deleteResult.deleted) {
      updated =
        (await this.deps.postRepo.updatePost(target.id, {
          status: 'draft',
          linkedinUrn: null,
          linkedinPostUrn: null,
          linkedinUrl: null,
          postedUrl: null,
          publishedAt: null,
          postedAt: null,
          notes: target.notes
            ? `${target.notes}\nDeleted from LinkedIn by ${actor.email}.`
            : `Deleted from LinkedIn by ${actor.email}.`,
        })) ?? target;
    }

    await this.deps.auditRepo.record({
      action: 'linkedin.post.undo',
      outcome: deleteResult.deleted ? 'success' : 'failure',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: deleteResult.deleted
        ? `Deleted LinkedIn post "${target.title}" (${postUrn})`
        : `Manual delete required for "${target.title}": ${deleteResult.reason ?? ''}`.slice(0, 190),
    });

    return {
      post: updated,
      deletedOnLinkedin: deleteResult.deleted,
      manualDeleteUrl,
      reason: deleteResult.reason,
    };
  }

  /**
   * Called automatically after LinkedIn OAuth reconnect so any `blocked` posts still within
   * their grace window re-enter `scheduled` status and publish on the next daily cron run.
   */
  async requeueBlockedPostsOnReconnect(): Promise<{ requeued: number; skipped: number }> {
    const blocked = await this.deps.postRepo.findBlockedPosts();
    if (blocked.length === 0) return { requeued: 0, skipped: 0 };

    const settings = await this.deps.schedulerRepo.getSettings();
    const tz = resolveValidTimezone(settings.timezone);
    const todayDate = getTodayInTimezone(this.deps.now(), tz);

    let requeued = 0;
    let skipped = 0;

    for (const post of blocked) {
      const grace = post.graceDays ?? settings.graceDays;
      const ageDays = post.scheduledDate ? diffDateKeys(todayDate, post.scheduledDate) : 0;

      if (ageDays > grace) {
        await this.deps.postRepo.updatePost(post.id, {
          status: 'skipped',
          lastError: `Skipped after reconnect: exceeded ${grace}-day grace period.`,
          error: `Skipped after reconnect: exceeded ${grace}-day grace period.`,
        });
        skipped += 1;
      } else {
        await this.deps.postRepo.updatePost(post.id, {
          status: 'scheduled',
          scheduledDate: post.scheduledDate ?? todayDate,
          lastError: null,
          error: null,
        });
        requeued += 1;
      }
    }

    if (requeued > 0) {
      await this.deps.notificationRepo
        .create({
          type: 'cron',
          severity: 'info',
          title: `${requeued} blocked LinkedIn post${requeued === 1 ? '' : 's'} re-queued`,
          message:
            'LinkedIn reconnected. Blocked posts still within their grace window will publish on the next daily run.',
          href: ADMIN_ROUTES.LINKEDIN,
        })
        .catch(() => undefined);
    }

    return { requeued, skipped };
  }

  // ---------------------------------------------------------------------------
  // Content Plan Rules CRUD + Preview
  // ---------------------------------------------------------------------------

  async listPlanRules(): Promise<ContentPlanRuleRecord[]> {
    return this.deps.schedulerRepo.listPlanRules();
  }

  async getPlanRule(id: string): Promise<ContentPlanRuleRecord> {
    const rule = await this.deps.schedulerRepo.findPlanRuleById(id);
    if (!rule) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Content plan rule not found.', 404);
    }
    return rule;
  }

  async createPlanRule(
    input: ContentPlanRuleCreateInput,
    actor: SchedulerActor,
  ): Promise<ContentPlanRuleRecord> {
    const created = await this.deps.schedulerRepo.createPlanRule(input);
    await this.deps.auditRepo.record({
      action: 'linkedin.plan.create',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Created content plan rule "${created.name}" (${describePlanRule(created)})`,
    });
    return created;
  }

  async updatePlanRule(
    id: string,
    patch: ContentPlanRuleUpdateInput,
    actor: SchedulerActor,
  ): Promise<ContentPlanRuleRecord> {
    const updated = await this.deps.schedulerRepo.updatePlanRule(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Content plan rule not found.', 404);
    }
    await this.deps.auditRepo.record({
      action: 'linkedin.plan.update',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated content plan rule "${updated.name}" (enabled=${updated.enabled})`,
    });
    return updated;
  }

  async deletePlanRule(id: string, actor: SchedulerActor): Promise<void> {
    const existing = await this.getPlanRule(id);
    await this.deps.schedulerRepo.deletePlanRule(id);
    await this.deps.auditRepo.record({
      action: 'linkedin.plan.delete',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted content plan rule "${existing.name}"`,
    });
  }

  async previewNextDays(days = 14): Promise<{
    timezone: string;
    startDate: string;
    endDate: string;
    items: PlanPreviewItem[];
  }> {
    const safeDays = Math.min(30, Math.max(1, days));
    const [settings, rules, allPosts] = await Promise.all([
      this.deps.schedulerRepo.getSettings(),
      this.deps.schedulerRepo.listPlanRules(),
      this.deps.postRepo.listPosts(),
    ]);
    const tz = resolveValidTimezone(settings.timezone);
    const now = this.deps.now();
    const todayDate = getTodayInTimezone(now, tz);
    const celebrations = await this.deps.getCelebrations(safeDays + 2, now);

    const existingByIdemKey = new Map<string, LinkedinPostRecord>();
    for (const p of allPosts) {
      if (p.idempotencyKey) {
        existingByIdemKey.set(p.idempotencyKey, p);
      }
    }

    const items: PlanPreviewItem[] = [];
    for (const rule of rules) {
      if (!rule.enabled) continue;
      const slots = computePlanDatesForWindow(
        rule,
        todayDate,
        safeDays,
        settings.quietDates,
        celebrations,
      );
      for (const slot of slots) {
        const key = `${rule.id}:${slot.date}`;
        const existing = existingByIdemKey.get(key) ?? null;
        const effectiveAutopilot =
          !settings.globalKillSwitch &&
          rule.autopilot &&
          settings.autopilotTypes.includes(rule.type);

        items.push({
          date: slot.date,
          weekdayLabel: slot.weekdayLabel,
          ruleId: rule.id,
          ruleName: rule.name,
          type: rule.type,
          sourcePolicy: rule.sourcePolicy,
          autopilot: effectiveAutopilot,
          willRequireApproval: !effectiveAutopilot,
          alreadyExists: existing !== null,
          existingPostId: existing?.id ?? null,
          quietDateSkipped: slot.quietDateSkipped,
          suggestedSubject: slot.suggestedSubject,
        });
      }
    }

    items.sort((a, b) => a.date.localeCompare(b.date) || a.ruleName.localeCompare(b.ruleName));

    return {
      timezone: tz,
      startDate: todayDate,
      endDate: addDaysToDateKey(todayDate, safeDays),
      items,
    };
  }

  // ---------------------------------------------------------------------------
  // Review Queue
  // ---------------------------------------------------------------------------

  async getReviewQueue(): Promise<ReviewQueueResponse> {
    const [posts, settings, rules] = await Promise.all([
      this.deps.postRepo.listReviewQueue(),
      this.deps.schedulerRepo.getSettings(),
      this.deps.schedulerRepo.listPlanRules(),
    ]);

    const thirtyDaysAgo = new Date(this.deps.now().getTime() - 30 * 86_400_000);
    const recentPosts = await this.deps.postRepo.findRecentPostsForDuplicateCheck(thirtyDaysAgo);
    const ruleNameMap = new Map(rules.map((r) => [r.id, r.name]));

    const items: ReviewQueueItem[] = [];
    for (const post of posts) {
      const linkedIdea = post.sourceIdeaId
        ? await this.deps.newsRepo.findById(post.sourceIdeaId)
        : null;
      const safety = evaluatePostSafety(
        post,
        settings,
        recentPosts,
        linkedIdea?.verified ?? null,
      );
      items.push({
        post,
        safety,
        ruleName: post.planRuleId ? ruleNameMap.get(post.planRuleId) ?? null : null,
      });
    }

    return {
      items,
      pendingCount: items.length,
      settings,
    };
  }

  async getReviewQueueCount(): Promise<number> {
    return this.deps.postRepo.countReviewQueue();
  }

  // ---------------------------------------------------------------------------
  // Daily Cron Task A: Publish due posts
  // ---------------------------------------------------------------------------

  async runTaskPublishDuePosts(options?: {
    timeBudgetMs?: number;
  }): Promise<DailyPublishTaskReport> {
    const startedMs = Date.now();
    const timeBudgetMs = options?.timeBudgetMs ?? LINKEDIN_SCHEDULER_DEFAULTS.PUBLISH_TIME_BUDGET_MS;
    const now = this.deps.now();
    const settings = await this.deps.schedulerRepo.getSettings();
    const tz = resolveValidTimezone(settings.timezone);
    const todayDate = getTodayInTimezone(now, tz);

    const report: DailyPublishTaskReport = {
      ranAt: now.toISOString(),
      timezone: tz,
      todayDate,
      skippedByLock: false,
      killSwitchActive: settings.globalKillSwitch,
      checked: 0,
      posted: [],
      blocked: [],
      failed: [],
      skipped: [],
      rolledOver: [],
      downgradedToReview: [],
      emailSent: false,
      durationMs: 1,
    };

    if (settings.globalKillSwitch) {
      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    }

    const lockKey = CACHE_KEYS.linkedinPublishLock();
    const lockOwner = crypto.randomUUID();
    const acquired = await this.deps.redis
      .set(lockKey, lockOwner, { nx: true, ex: 120 })
      .catch(() => 'OK');

    if (acquired !== 'OK') {
      report.skippedByLock = true;
      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    }

    try {
      const duePosts = await this.deps.postRepo.findDueScheduledPostsByDate(todayDate);
      report.checked = duePosts.length;

      if (duePosts.length === 0) {
        report.durationMs = Math.max(1, Date.now() - startedMs);
        return report;
      }

      // Compute recent posted counts for daily/weekly/spacing caps
      const fourteenDaysAgo = new Date(now.getTime() - 14 * 86_400_000);
      const recentPosted = await this.deps.postRepo.findPostedSince(fourteenDaysAgo);
      const currentWeekKey = getIsoWeekKeyFromDateKey(todayDate);

      let postedTodayCount = 0;
      let postedThisWeekCount = 0;
      let lastPostedAtMs = 0;

      for (const p of recentPosted) {
        const tsStr = p.publishedAt || p.postedAt;
        if (!tsStr) continue;
        const tsMs = Date.parse(tsStr);
        if (Number.isNaN(tsMs)) continue;
        if (tsMs > lastPostedAtMs) lastPostedAtMs = tsMs;
        const pDateKey = formatDateInTimezone(new Date(tsMs), tz);
        if (pDateKey === todayDate) postedTodayCount += 1;
        if (getIsoWeekKeyFromDateKey(pDateKey) === currentWeekKey) postedThisWeekCount += 1;
      }

      const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
      const recentPostsForDupes = await this.deps.postRepo.findRecentPostsForDuplicateCheck(
        thirtyDaysAgo,
      );

      const isQuietToday = settings.quietDates.includes(todayDate);
      const account = await this.resolvePrimaryLinkedinAccount();
      const siteUrl = getPublicSiteUrl();

      for (const post of duePosts) {
        if (Date.now() - startedMs >= timeBudgetMs) {
          break;
        }

        const postGrace = post.graceDays ?? settings.graceDays;
        const scheduledKey = post.scheduledDate ?? todayDate;
        const ageDays = diffDateKeys(todayDate, scheduledKey);

        // 1. Grace period check
        if (ageDays > postGrace) {
          const reason = `Missed ${postGrace}-day grace period (scheduled for ${scheduledKey}).`;
          await this.deps.postRepo.updatePost(post.id, {
            status: 'skipped',
            lastError: reason,
            error: reason,
          });
          report.skipped.push({ id: post.id, title: post.title, reason });
          await this.deps.notificationRepo
            .create({
              type: 'cron',
              severity: 'warning',
              title: `LinkedIn post skipped (grace expired): ${post.title}`,
              message: reason,
              href: ADMIN_ROUTES.LINKEDIN,
            })
            .catch(() => undefined);
          continue;
        }

        // 2. Quiet date rollover
        if (isQuietToday) {
          const nextDate = nextNonQuietDate(todayDate, settings.quietDates);
          const reason = `Today (${todayDate}) is a quiet date; rolled to ${nextDate}.`;
          await this.deps.postRepo.updatePost(post.id, {
            scheduledDate: nextDate,
            scheduledFor: buildScheduledForIso(nextDate, post.preferredTime, tz),
          });
          report.rolledOver.push({ id: post.id, title: post.title, newDate: nextDate, reason });
          continue;
        }

        // 3. Daily / weekly / spacing cap checks
        const hoursSinceLast =
          lastPostedAtMs > 0 ? (now.getTime() - lastPostedAtMs) / 3_600_000 : Infinity;

        if (
          postedTodayCount >= settings.maxPostsPerDay ||
          postedThisWeekCount >= settings.maxPostsPerWeek ||
          hoursSinceLast < settings.minHoursBetweenPosts
        ) {
          const nextDate = nextNonQuietDate(todayDate, settings.quietDates);
          const capReason =
            postedTodayCount >= settings.maxPostsPerDay
              ? `Daily cap (${settings.maxPostsPerDay}/day) reached`
              : postedThisWeekCount >= settings.maxPostsPerWeek
                ? `Weekly cap (${settings.maxPostsPerWeek}/week) reached`
                : `Min spacing (${settings.minHoursBetweenPosts}h) not elapsed`;
          await this.deps.postRepo.updatePost(post.id, {
            scheduledDate: nextDate,
            scheduledFor: buildScheduledForIso(nextDate, post.preferredTime, tz),
          });
          report.rolledOver.push({
            id: post.id,
            title: post.title,
            newDate: nextDate,
            reason: `${capReason}; rolled to ${nextDate}.`,
          });
          continue;
        }

        // 3.5. Celebration verification guard (never publish an unverified variable celebration date)
        if (post.source?.kind === 'celebration' && post.source.refId) {
          const targetYear = Number((post.scheduledDate || todayDate).slice(0, 4)) || now.getUTCFullYear();
          const verification = await this.deps.assertCelebrationVerified(post.source.refId, targetYear);
          if (!verification.ok) {
            const reason = verification.reason || 'date not verified';
            await this.deps.postRepo.updatePost(post.id, {
              status: 'auto_draft',
              autopilot: false,
              lastError: reason,
              error: reason,
            });
            report.downgradedToReview.push({
              id: post.id,
              title: post.title,
              reasons: [reason],
            });
            await this.deps.notificationRepo
              .create({
                type: 'cron',
                severity: 'warning',
                title: `Celebration post paused (${reason}): ${post.title}`,
                message: 'Verify or manually confirm the celebration date before publishing.',
                href: ADMIN_ROUTES.CALENDAR_CELEBRATIONS,
              })
              .catch(() => undefined);
            continue;
          }
        }

        // 3.6. Missing required image policy enforcement
        const attachedImageUrl =
          post.image?.asset?.url || post.mediaUrl || post.media[0]?.url || '';
        if (post.image?.required && !attachedImageUrl) {
          if (settings.missingImagePolicy === 'block-and-alert') {
            const reason = 'Required post image is missing. Attach an image to publish.';
            await this.deps.postRepo.updatePost(post.id, {
              status: 'blocked',
              lastError: reason,
              error: reason,
            });
            report.blocked.push({ id: post.id, title: post.title, reason });
            await this.deps.notificationRepo
              .create({
                type: 'cron',
                severity: 'warning',
                title: `LinkedIn post blocked (image missing): ${post.title}`,
                message: 'Open Post Images to copy a generated prompt and attach an image.',
                href: ADMIN_ROUTES.LINKEDIN_IMAGES,
              })
              .catch(() => undefined);
            continue;
          }
          if (settings.missingImagePolicy === 'wait-up-to-N-days') {
            if (ageDays < settings.missingImageWaitDays) {
              const nextDate = nextNonQuietDate(todayDate, settings.quietDates);
              const reason = `Waiting for required image (${ageDays + 1}/${settings.missingImageWaitDays}d); rolled to ${nextDate}.`;
              await this.deps.postRepo.updatePost(post.id, {
                scheduledDate: nextDate,
                scheduledFor: buildScheduledForIso(nextDate, post.preferredTime, tz),
                lastError: reason,
                error: reason,
              });
              report.rolledOver.push({ id: post.id, title: post.title, newDate: nextDate, reason });
              continue;
            }
            const reason = `Image still missing after ${settings.missingImageWaitDays}-day wait window.`;
            await this.deps.postRepo.updatePost(post.id, {
              status: 'blocked',
              lastError: reason,
              error: reason,
            });
            report.blocked.push({ id: post.id, title: post.title, reason });
            continue;
          }
          // 'post-text-only': proceed to publish without image (only if not blocked by autopilot gate below)
        }

        // 4. Autopilot pre-send safety gate (re-check right before publishing)
        if (post.autopilot) {
          const canonicalType = normalizeLinkedinPostType(post.postType);
          const linkedIdea = post.sourceIdeaId
            ? await this.deps.newsRepo.findById(post.sourceIdeaId)
            : null;
          const safety = evaluatePostSafety(
            post,
            settings,
            recentPostsForDupes,
            linkedIdea?.verified ?? null,
          );
          const typeAllowed = settings.autopilotTypes.includes(canonicalType);
          const failures = [...safety.blockingFailures];
          if (!typeAllowed) {
            failures.push(`Autopilot disabled for "${LINKEDIN_POST_TYPE_LABELS[canonicalType]}" posts.`);
          }
          if (post.image?.required && !attachedImageUrl) {
            failures.push('Autopilot cannot publish a post with image required until an image is attached.');
          }

          if (failures.length > 0) {
            const summaryReason = `Autopilot safety check failed: ${failures.join(' ')}`;
            await this.deps.postRepo.updatePost(post.id, {
              status: 'auto_draft',
              autopilot: false,
              approved: false,
              lastError: summaryReason.slice(0, 580),
              error: summaryReason.slice(0, 580),
            });
            report.downgradedToReview.push({
              id: post.id,
              title: post.title,
              reasons: failures,
            });
            await this.deps.notificationRepo
              .create({
                type: 'cron',
                severity: 'warning',
                title: `Autopilot post moved to Review Queue: ${post.title}`,
                message: failures[0],
                href: ADMIN_ROUTES.LINKEDIN_REVIEW,
              })
              .catch(() => undefined);
            continue;
          }
        }

        // 5. Atomic claim (`scheduled` -> `publishing`) so concurrent workers can never double-publish
        const claimed = await this.deps.postRepo.claimPostForPublishing(post.id, ['scheduled']);
        if (!claimed) {
          continue;
        }

        // 6. Verify connected LinkedIn account
        if (
          !account ||
          !account.externalId ||
          account.status === 'needs_reconnect' ||
          account.status === 'revoked'
        ) {
          const reason = !account
            ? 'LinkedIn account is not connected.'
            : account.lastError || 'LinkedIn token expired or needs reconnect.';
          await this.markPostBlockedAndAlert(claimed, reason, siteUrl);
          report.blocked.push({ id: claimed.id, title: claimed.title, reason });
          continue;
        }

        // 7. Upload image asset if attached (never half-post without image on upload error) & publish via Token Manager
        const commentary = formatLinkedinPostText(claimed.body, claimed.hashtags);
        const authorUrn = account.externalId;

        try {
          let imageUrn = claimed.image?.linkedinImageUrn || undefined;
          const effectiveMediaUrl =
            claimed.image?.asset?.url || claimed.mediaUrl || claimed.media[0]?.url || undefined;
          const effectiveMediaAlt =
            claimed.image?.altText || claimed.mediaAlt || claimed.media[0]?.alt || undefined;

          if (effectiveMediaUrl && !imageUrn) {
            const uploaded = await this.deps.callWithAccount(account.id, (accessToken) =>
              this.deps.uploadImageApi({
                accessToken,
                authorUrn,
                imageUrl: effectiveMediaUrl,
              }),
            );
            imageUrn = uploaded.imageUrn;
            await this.deps.postRepo.updatePost(claimed.id, {
              image: {
                required: claimed.image?.required ?? false,
                prompts: claimed.image?.prompts ?? [],
                selectedPromptIndex: claimed.image?.selectedPromptIndex ?? 0,
                asset: claimed.image?.asset ?? null,
                altText: claimed.image?.altText ?? effectiveMediaAlt ?? '',
                uploadError: null,
                linkedinImageUrn: imageUrn,
                status: 'uploaded',
              },
            });
          }

          const published = await this.deps.callWithAccount(account.id, (accessToken) =>
            this.deps.publishApi({
              accessToken,
              authorUrn,
              commentary,
              imageUrn,
              mediaUrl: imageUrn ? undefined : effectiveMediaUrl,
              mediaAlt: effectiveMediaAlt,
              linkUrl: claimed.linkUrl || undefined,
              linkTitle: claimed.linkTitle || undefined,
              linkDescription: claimed.linkDescription || undefined,
            }),
          );

          const publishedAtIso = this.deps.now().toISOString();
          await this.deps.postRepo.updatePost(claimed.id, {
            status: 'posted',
            publishedAt: publishedAtIso,
            postedAt: publishedAtIso,
            linkedinUrn: published.postUrn,
            linkedinPostUrn: published.postUrn,
            linkedinUrl: published.postedUrl,
            postedUrl: published.postedUrl,
            attempts: claimed.attempts + 1,
            lastError: null,
            error: null,
          });

          postedTodayCount += 1;
          postedThisWeekCount += 1;
          lastPostedAtMs = Date.parse(publishedAtIso);
          recentPostsForDupes.unshift({
            ...claimed,
            status: 'posted',
            publishedAt: publishedAtIso,
            linkedinUrn: published.postUrn,
            linkedinUrl: published.postedUrl,
          });

          report.posted.push({
            id: claimed.id,
            title: claimed.title,
            linkedinUrl: published.postedUrl,
            autopilot: claimed.autopilot,
          });

          await this.deps.auditRepo.record({
            action: 'linkedin.post.publish',
            outcome: 'success',
            actorEmail: SYSTEM_CRON_ACTOR.email,
            ipHash: SYSTEM_CRON_ACTOR.ipHash,
            userAgent: SYSTEM_CRON_ACTOR.userAgent,
            reason: `Daily cron published "${claimed.title}" (${published.postUrn})`,
          });
        } catch (err) {
          const nextAttempts = claimed.attempts + 1;
          const errMessage = sanitizeErrorMessage(
            err instanceof Error ? err.message : 'LinkedIn publish error',
          );

          // Timeout with unknown outcome -> check recent LinkedIn posts before retrying to avoid duplicates
          if (isTimeoutUnknownOutcomeError(err)) {
            const matched = await this.checkRecentPostsForDuplicateMatch(
              account.id,
              authorUrn,
              commentary,
              now.getTime(),
            );
            if (matched) {
              const publishedAtIso = this.deps.now().toISOString();
              await this.deps.postRepo.updatePost(claimed.id, {
                status: 'posted',
                publishedAt: publishedAtIso,
                postedAt: publishedAtIso,
                linkedinUrn: matched.urn,
                linkedinPostUrn: matched.urn,
                linkedinUrl: matched.postedUrl,
                postedUrl: matched.postedUrl,
                attempts: nextAttempts,
                lastError: null,
                error: null,
              });
              postedTodayCount += 1;
              postedThisWeekCount += 1;
              lastPostedAtMs = Date.parse(publishedAtIso);
              report.posted.push({
                id: claimed.id,
                title: claimed.title,
                linkedinUrl: matched.postedUrl,
                autopilot: claimed.autopilot,
              });
              continue;
            }
          }

          if (isAuthError(err)) {
            await this.markPostBlockedAndAlert(claimed, errMessage, siteUrl);
            report.blocked.push({ id: claimed.id, title: claimed.title, reason: errMessage });
          } else if (isTransientRetryableError(err) && nextAttempts < settings.retryLimit) {
            const nextDate = nextNonQuietDate(todayDate, settings.quietDates);
            await this.deps.postRepo.updatePost(claimed.id, {
              status: 'scheduled',
              scheduledDate: nextDate,
              scheduledFor: buildScheduledForIso(nextDate, claimed.preferredTime, tz),
              attempts: nextAttempts,
              lastError: `Attempt ${nextAttempts}/${settings.retryLimit} failed (${errMessage}); rolled to ${nextDate}.`,
              error: `Attempt ${nextAttempts}/${settings.retryLimit} failed (${errMessage}); rolled to ${nextDate}.`,
            });
            report.rolledOver.push({
              id: claimed.id,
              title: claimed.title,
              newDate: nextDate,
              reason: `Transient error (${errMessage}); retry ${nextAttempts}/${settings.retryLimit} on ${nextDate}.`,
            });
          } else {
            await this.deps.postRepo.updatePost(claimed.id, {
              status: 'failed',
              attempts: nextAttempts,
              lastError: errMessage.slice(0, 580),
              error: errMessage.slice(0, 580),
            });
            report.failed.push({
              id: claimed.id,
              title: claimed.title,
              reason: errMessage,
              attempts: nextAttempts,
            });
            await this.deps.notificationRepo
              .create({
                type: 'cron',
                severity: 'error',
                title: `LinkedIn post failed: ${claimed.title}`,
                message: errMessage,
                href: ADMIN_ROUTES.LINKEDIN,
              })
              .catch(() => undefined);
          }
        }
      }

      // Send daily report email when anything happened
      const hasActivity =
        report.posted.length > 0 ||
        report.blocked.length > 0 ||
        report.failed.length > 0 ||
        report.skipped.length > 0 ||
        report.downgradedToReview.length > 0;

      const adminEmail = getEnv().ADMIN_EMAIL;
      if (hasActivity && adminEmail) {
        const [pendingReviewCount, celebrationReviewItems, imageWorklist] = await Promise.all([
          this.deps.postRepo.countReviewQueue(),
          celebrationVerifyService.listReviewQueue().catch(() => []),
          linkedinImagesService.getImageWorklist({ days: 14 }).catch(() => null),
        ]);
        const celebrationSummary =
          celebrationReviewItems.length > 0
            ? `${celebrationReviewItems.length} celebration date(s) awaiting manual verification`
            : 'All upcoming celebration dates verified';
        const missingImagesSummary =
          imageWorklist && imageWorklist.summary.needsImage > 0
            ? `${imageWorklist.summary.needsImage} upcoming post(s) missing images (${imageWorklist.summary.promptReady} prompt-ready)`
            : 'All upcoming posts with required images are ready';

        report.emailSent = await this.deps
          .sendEmail({
            to: adminEmail,
            subject: `LinkedIn Daily Report (${todayDate}): ${report.posted.length} posted, ${report.blocked.length + report.failed.length} attention`,
            template: 'linkedin-daily-report',
            data: {
              todayDate,
              timezone: tz,
              dateLabel: `${todayDate} (${tz})`,
              posted: report.posted,
              blocked: report.blocked,
              failed: report.failed,
              skipped: report.skipped,
              rolledOver: report.rolledOver,
              downgradedToReview: report.downgradedToReview,
              pendingReviewCount,
              celebrationSummary,
              missingImagesSummary,
              adminLinkedinUrl: `${siteUrl}${ADMIN_ROUTES.LINKEDIN}`,
              adminReviewUrl: `${siteUrl}${ADMIN_ROUTES.LINKEDIN_REVIEW}`,
              imagesWorklistUrl: `${siteUrl}${ADMIN_ROUTES.LINKEDIN_IMAGES}`,
              studioUrl: `${siteUrl}${ADMIN_ROUTES.LINKEDIN}`,
              reviewQueueUrl: `${siteUrl}${ADMIN_ROUTES.LINKEDIN_REVIEW}`,
              connectionsUrl: `${siteUrl}${ADMIN_ROUTES.CONNECTIONS}`,
            },
          })
          .catch(() => false);
      }

      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    } finally {
      const owner = await this.deps.redis.get<string>(lockKey).catch(() => null);
      if (owner === lockOwner) {
        await this.deps.redis.del(lockKey).catch(() => undefined);
      }
    }
  }

  private async checkRecentPostsForDuplicateMatch(
    accountId: string,
    authorUrn: string,
    commentary: string,
    nowMs: number,
  ): Promise<RecentLinkedinPostItem | null> {
    try {
      const recent = await this.deps.callWithAccount(accountId, (accessToken) =>
        this.deps.listRecentApi({ accessToken, authorUrn, count: 5 }),
      );
      const needle = commentary.trim().slice(0, 120).toLowerCase();
      for (const item of recent) {
        const recentText = item.commentary.trim().slice(0, 120).toLowerCase();
        const within15Min = !item.createdAtMs || Math.abs(nowMs - item.createdAtMs) <= 15 * 60_000;
        if (within15Min && needle && recentText === needle) {
          return item;
        }
      }
    } catch {
      // Best-effort check only
    }
    return null;
  }

  private async markPostBlockedAndAlert(
    post: LinkedinPostRecord,
    reason: string,
    siteUrl: string,
  ): Promise<void> {
    await this.deps.postRepo.updatePost(post.id, {
      status: 'blocked',
      lastError: reason.slice(0, 580),
      error: reason.slice(0, 580),
    });

    await this.deps.notificationRepo
      .create({
        type: 'security',
        severity: 'error',
        title: `LinkedIn post blocked (reconnect required): ${post.title}`,
        message: reason,
        href: ADMIN_ROUTES.CONNECTIONS,
      })
      .catch(() => undefined);

    const adminEmail = getEnv().ADMIN_EMAIL;
    if (adminEmail) {
      await this.deps
        .sendEmail({
          to: adminEmail,
          subject: `[Action Required] LinkedIn post blocked: ${post.title}`,
          template: 'post-blocked',
          data: {
            postTitle: post.title,
            scheduledDate: post.scheduledDate || 'Today',
            graceDays: post.graceDays,
            reason,
            reconnectUrl: `${siteUrl}${ADMIN_ROUTES.CONNECTIONS}`,
            studioUrl: `${siteUrl}${ADMIN_ROUTES.LINKEDIN}`,
          },
        })
        .catch(() => undefined);
    }
  }

  // ---------------------------------------------------------------------------
  // Daily Cron Task B: Generate upcoming posts from ContentPlanRules
  // ---------------------------------------------------------------------------

  async runTaskGenerateUpcomingPosts(options?: {
    timeBudgetMs?: number;
    ruleId?: string;
    actor?: SchedulerActor;
  }): Promise<DailyGenerateTaskReport> {
    const startedMs = Date.now();
    const timeBudgetMs = options?.timeBudgetMs ?? LINKEDIN_SCHEDULER_DEFAULTS.GENERATE_TIME_BUDGET_MS;
    const now = this.deps.now();
    const settings = await this.deps.schedulerRepo.getSettings();
    const tz = resolveValidTimezone(settings.timezone);
    const todayDate = getTodayInTimezone(now, tz);

    const report: DailyGenerateTaskReport = {
      ranAt: now.toISOString(),
      timezone: tz,
      skippedByLock: false,
      rulesEvaluated: 0,
      created: [],
      skippedExisting: 0,
      skippedBudget: 0,
      errors: [],
      durationMs: 1,
    };

    const lockKey = CACHE_KEYS.linkedinGenerateLock();
    const lockOwner = crypto.randomUUID();
    const acquired = await this.deps.redis
      .set(lockKey, lockOwner, { nx: true, ex: 120 })
      .catch(() => 'OK');

    if (acquired !== 'OK') {
      report.skippedByLock = true;
      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    }

    try {
      const allRules = await this.deps.schedulerRepo.listPlanRules();
      const targetRules = allRules.filter(
        (r) => r.enabled && (!options?.ruleId || r.id === options.ruleId),
      );
      report.rulesEvaluated = targetRules.length;

      if (targetRules.length === 0) {
        report.durationMs = Math.max(1, Date.now() - startedMs);
        return report;
      }

      const [newsFeed, articles, targets, recentPosts] = await Promise.all([
        this.deps.newsRepo
          .listNewsItems({
            search: '',
            category: 'all',
            verifiedOnly: true,
            includeDismissed: false,
            limit: 30,
          })
          .catch(() => ({ items: [] as NewsIdeaRecord[], counts: {} })),
        this.deps.postRepo.listArticles().catch(() => []),
        this.deps.targetRepo.listTargets().catch(() => []),
        this.deps.postRepo.findRecentPostsForDuplicateCheck(
          new Date(now.getTime() - 30 * 86_400_000),
        ),
      ]);

      const celebrations = await this.deps.getCelebrations(settings.generationWindowDays + 2, now);
      const usedNewsIds = new Set<string>(
        recentPosts
          .map((p: LinkedinPostRecord) => p.sourceIdeaId)
          .filter((id: string | null): id is string => Boolean(id)),
      );

      for (const rule of targetRules) {
        if (Date.now() - startedMs >= timeBudgetMs) {
          report.skippedBudget += 1;
          break;
        }

        const windowDays = Math.min(settings.generationWindowDays, Math.max(1, rule.leadDays));
        const slots = computePlanDatesForWindow(
          rule,
          todayDate,
          windowDays,
          settings.quietDates,
          celebrations,
        );

        for (const slot of slots) {
          if (slot.quietDateSkipped) continue;
          if (Date.now() - startedMs >= timeBudgetMs) {
            report.skippedBudget += 1;
            break;
          }

          const idempotencyKey = `${rule.id}:${slot.date}`;
          const existing = await this.deps.postRepo.findByIdempotencyKey(idempotencyKey);
          if (existing) {
            report.skippedExisting += 1;
            continue;
          }

          try {
            const grounded = this.pickGroundedInput(
              rule,
              slot,
              newsFeed.items,
              usedNewsIds,
              articles,
              targets,
            );
            if (!grounded) {
              continue;
            }

            if (grounded.newsItem) {
              usedNewsIds.add(grounded.newsItem.id);
            }

            const prompt = this.buildPlanGenerationPrompt(rule, slot.date, grounded);
            const ai = await this.deps.generateAiPost({
              system:
                'You write authentic, deeply technical LinkedIn posts for Abhishek Garg (Senior AI & Full Stack Engineer). Never invent facts, never use hype or clickbait, always credit verified source links for news, mark opinions clearly, and never auto-tag people with @mentions.',
              prompt,
            });

            const cleanTags = ai.data.hashtags
              .map(normalizeHashtag)
              .filter(Boolean)
              .slice(0, LINKEDIN_MAX_HASHTAGS);

            const draftCandidate = {
              id: 'pending',
              title: ai.data.title.slice(0, 160),
              hook: ai.data.hook.slice(0, 400),
              body: ai.data.body.slice(0, 2900),
              hashtags: cleanTags,
              postType: rule.type as LinkedinPostType,
              linkUrl: grounded.linkUrl,
              verifiedSources: grounded.verifiedSources,
              source: grounded.source,
              sourceIdeaId: grounded.sourceIdeaId,
            };

            const safety = evaluatePostSafety(
              draftCandidate,
              settings,
              recentPosts,
              grounded.newsItem ? grounded.newsItem.verified : null,
            );

            const canAutopilot =
              !settings.globalKillSwitch &&
              rule.autopilot &&
              settings.autopilotTypes.includes(rule.type) &&
              safety.passed;

            const status: LinkedinPostStatus = canAutopilot ? 'scheduled' : 'auto_draft';
            const nowIso = this.deps.now().toISOString();

            const created = await this.deps.postRepo.createPost({
              title: draftCandidate.title,
              hook: draftCandidate.hook,
              body: draftCandidate.body,
              hashtags: cleanTags,
              imageIdea: ai.data.imageIdea.slice(0, 500),
              postType: rule.type,
              tone: rule.tone,
              length: 'medium',
              language: rule.language,
              ctaStyle: 'question',
              status,
              approved: canAutopilot,
              approvedAt: canAutopilot ? nowIso : null,
              approvedBy: canAutopilot ? 'autopilot' : null,
              autopilot: canAutopilot,
              verifiedSources: grounded.verifiedSources,
              scheduledDate: slot.date,
              preferredTime: '09:00',
              scheduledFor: buildScheduledForIso(slot.date, '09:00', tz),
              graceDays: settings.graceDays,
              mediaUrl: '',
              mediaAlt: '',
              media: [],
              linkUrl: grounded.linkUrl,
              linkTitle: grounded.linkTitle,
              linkDescription: grounded.linkDescription,
              source: grounded.source,
              sourceIdeaId: grounded.sourceIdeaId,
              targetCompanyId: grounded.targetCompanyId,
              articleId: grounded.articleId,
              planRuleId: rule.id,
              idempotencyKey,
              createdReason: grounded.createdReason,
              generationMeta: {
                provider: ai.provider,
                model: ai.modelName,
                promptVersion: 'content-plan-v1',
                inputs: {
                  ruleId: rule.id,
                  ruleName: rule.name,
                  scheduledDate: slot.date,
                  sourceKind: grounded.source.kind,
                },
              },
              notes: '',
              suggestedMentions: [],
              impressions: 0,
              reactions: 0,
              comments: 0,
            });

            // Auto-generate 3 tailored image prompt concepts for newly drafted scheduled posts
            if (Date.now() - startedMs < timeBudgetMs - 1_500) {
              await this.deps.generateImagePromptsForPost(created.id).catch(() => undefined);
            }

            recentPosts.unshift(created);
            report.created.push({
              id: created.id,
              title: created.title,
              scheduledDate: slot.date,
              status: created.status,
              ruleName: rule.name,
            });
          } catch (err) {
            const msg = sanitizeErrorMessage(
              err instanceof Error ? err.message : 'Generation failed',
            );
            report.errors.push(`${rule.name} (${slot.date}): ${msg}`);
            logger.warn('LinkedIn plan generation failed for slot', {
              ruleId: rule.id,
              date: slot.date,
              error: msg,
            });
          }
        }
      }

      const autoDraftsCreated = report.created.filter((c) => c.status === 'auto_draft').length;
      if (autoDraftsCreated > 0) {
        await this.deps.notificationRepo
          .create({
            type: 'cron',
            severity: 'info',
            title: `${autoDraftsCreated} new LinkedIn draft${autoDraftsCreated === 1 ? '' : 's'} ready for review`,
            message: 'Review, approve, edit, or regenerate auto-drafted posts in the Review Queue.',
            href: ADMIN_ROUTES.LINKEDIN_REVIEW,
          })
          .catch(() => undefined);
      }

      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    } finally {
      const owner = await this.deps.redis.get<string>(lockKey).catch(() => null);
      if (owner === lockOwner) {
        await this.deps.redis.del(lockKey).catch(() => undefined);
      }
    }
  }

  private pickGroundedInput(
    rule: ContentPlanRuleRecord,
    slot: ComputedPlanSlot,
    verifiedNews: NewsIdeaRecord[],
    usedNewsIds: Set<string>,
    articles: Array<{ id: string; title: string; slug: string; excerpt: string; status: string }>,
    targets: Array<{ id: string; company: string; website: string; techStack: string[]; notes: string }>,
  ): {
    contextText: string;
    linkUrl: string;
    linkTitle: string;
    linkDescription: string;
    verifiedSources: boolean;
    source: LinkedinPostRecord['source'];
    sourceIdeaId: string | null;
    targetCompanyId: string | null;
    articleId: string | null;
    createdReason: string;
    newsItem?: NewsIdeaRecord;
  } | null {
    if (rule.type === 'celebration' || rule.recurrence.kind === 'celebration-days') {
      const cel = slot.celebration;
      if (!cel) return null;
      return {
        contextText: `Observance: ${cel.title} on ${cel.date} (${cel.category}). Context: ${cel.summary}`,
        linkUrl: '',
        linkTitle: cel.title,
        linkDescription: cel.summary,
        verifiedSources: true,
        source: { kind: 'celebration', refId: cel.id },
        sourceIdeaId: null,
        targetCompanyId: null,
        articleId: null,
        createdReason: `Plan rule "${rule.name}" matched celebration: ${cel.title} (${cel.date})`,
      };
    }

    if (rule.type === 'news' || rule.sourcePolicy === 'verified-news-only') {
      const candidate = verifiedNews.find((item) => {
        if (!item.verified || item.dismissed || usedNewsIds.has(item.id)) return false;
        if (rule.category && item.category !== rule.category) return false;
        return true;
      }) ?? verifiedNews.find((item) => item.verified && !item.dismissed && !usedNewsIds.has(item.id));

      if (!candidate) {
        return null;
      }

      return {
        contextText: [
          `Verified News Title: ${candidate.title}`,
          `Source: ${candidate.sourceName} (${candidate.finalUrl || candidate.sourceUrl})`,
          `Summary: ${candidate.summary}`,
          candidate.whyItMatters ? `Why it matters: ${candidate.whyItMatters}` : '',
          candidate.postAngle ? `Suggested angle: ${candidate.postAngle}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        linkUrl: candidate.finalUrl || candidate.sourceUrl,
        linkTitle: candidate.title,
        linkDescription: candidate.summary.slice(0, 260),
        verifiedSources: Boolean(candidate.verified),
        source: { kind: 'news-item', refId: candidate.id },
        sourceIdeaId: candidate.id,
        targetCompanyId: candidate.companyId ?? null,
        articleId: null,
        createdReason: `Plan rule "${rule.name}" using verified news from ${candidate.sourceName}`,
        newsItem: candidate,
      };
    }

    if (rule.type === 'target-company' && targets.length > 0) {
      const target = targets[0];
      return {
        contextText: [
          `Target Engineering Organization: ${target.company}`,
          `Stack of interest: ${target.techStack.join(', ') || 'AI / Full Stack'}`,
          `Research notes: ${target.notes || 'Share thoughtful engineering perspective relevant to this stack without sounding salesy.'}`,
        ].join('\n'),
        linkUrl: target.website || '',
        linkTitle: target.company,
        linkDescription: `Engineering insight related to ${target.company}'s stack`,
        verifiedSources: true,
        source: { kind: 'cron', refId: target.id },
        sourceIdeaId: null,
        targetCompanyId: target.id,
        articleId: null,
        createdReason: `Plan rule "${rule.name}" focused on target company ${target.company}`,
      };
    }

    if (rule.type === 'article-share') {
      const published = articles.find((a) => a.status === 'published');
      if (!published) return null;
      const url = `${getPublicSiteUrl()}/articles/${published.slug}`;
      return {
        contextText: `Portfolio Article: ${published.title}\nExcerpt: ${published.excerpt}\nURL: ${url}`,
        linkUrl: url,
        linkTitle: published.title,
        linkDescription: published.excerpt.slice(0, 240),
        verifiedSources: true,
        source: { kind: 'cron', refId: published.id },
        sourceIdeaId: null,
        targetCompanyId: null,
        articleId: published.id,
        createdReason: `Plan rule "${rule.name}" sharing portfolio article "${published.title}"`,
      };
    }

    // Own activity / projects / technical insight / learning grounded strictly in verified portfolio samples
    const featuredProject = projectsSample[0];
    const topSkills = skillsSample
      .flatMap((cat) => cat.skills.filter((s) => s.featured).map((s) => s.name))
      .slice(0, 8)
      .join(', ');

    return {
      contextText: [
        `Author: ${profileSample.fullName} — ${profileSample.headline}`,
        `Topic hints: ${rule.topicHints.join(', ') || 'Production AI systems, Next.js architecture, TypeScript reliability'}`,
        `Verified Skills: ${topSkills}`,
        featuredProject
          ? `Portfolio Project Reference: ${featuredProject.title} — ${featuredProject.tagline}`
          : '',
        `Career context: ${experienceSample[0]?.role ?? 'Senior Full Stack Engineer'}`,
      ]
        .filter(Boolean)
        .join('\n'),
      linkUrl: '',
      linkTitle: '',
      linkDescription: '',
      verifiedSources: true,
      source: { kind: 'cron', refId: rule.id },
      sourceIdeaId: null,
      targetCompanyId: null,
      articleId: null,
      createdReason: `Plan rule "${rule.name}" (${rule.type}) for ${slot.date}`,
    };
  }

  private buildPlanGenerationPrompt(
    rule: ContentPlanRuleRecord,
    scheduledDate: string,
    grounded: {
      contextText: string;
      linkUrl: string;
    },
  ): string {
    return [
      `Draft ONE LinkedIn post for Abhishek Garg scheduled for ${scheduledDate}.`,
      `Post type: ${rule.type}`,
      `Tone: ${rule.tone}`,
      `Language: ${rule.language}`,
      rule.topicHints.length > 0 ? `Topic focus: ${rule.topicHints.join(', ')}` : '',
      '',
      'GROUNDED INPUTS (do NOT invent any facts outside this context):',
      grounded.contextText,
      '',
      'MANDATORY REQUIREMENTS:',
      '- Never fabricate benchmarks, company metrics, degrees, or announcements.',
      grounded.linkUrl
        ? `- Include the exact source URL (${grounded.linkUrl}) cleanly at the end of the body or reference it clearly.`
        : '- Do not fabricate any URLs.',
      '- Clearly distinguish factual reporting from personal engineering opinion ("In my view...", "From production experience...").',
      '- Zero hype words, zero clickbait, zero @mentions (never auto-tag people).',
      `- Body strictly under 2400 characters; at most ${LINKEDIN_MAX_HASHTAGS} concise relevant hashtags.`,
      '- Return strictly JSON: { "title": string, "hook": string, "body": string, "hashtags": string[], "imageIdea": string }.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  // ---------------------------------------------------------------------------
  // Daily Cron Task C: Housekeeping
  // ---------------------------------------------------------------------------

  async runTaskHousekeeping(options?: {
    timeBudgetMs?: number;
  }): Promise<DailyHousekeepingTaskReport> {
    const startedMs = Date.now();
    const timeBudgetMs = options?.timeBudgetMs ?? LINKEDIN_SCHEDULER_DEFAULTS.HOUSEKEEPING_TIME_BUDGET_MS;
    const now = this.deps.now();

    const report: DailyHousekeepingTaskReport = {
      ranAt: now.toISOString(),
      skippedByLock: false,
      staleAutoDraftsSkipped: 0,
      newsRefreshed: false,
      durationMs: 1,
    };

    const lockKey = CACHE_KEYS.linkedinHousekeepingLock();
    const lockOwner = crypto.randomUUID();
    const acquired = await this.deps.redis
      .set(lockKey, lockOwner, { nx: true, ex: 60 })
      .catch(() => 'OK');

    if (acquired !== 'OK') {
      report.skippedByLock = true;
      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    }

    try {
      const cutoff = new Date(
        now.getTime() - LINKEDIN_SCHEDULER_DEFAULTS.STALE_AUTO_DRAFT_DAYS * 86_400_000,
      );
      report.staleAutoDraftsSkipped = await this.deps.postRepo.markStaleAutoDraftsSkipped(cutoff);

      // Refresh news cache if stale (>20h since newest item) and within remaining time budget
      const remainingMs = timeBudgetMs - (Date.now() - startedMs);
      if (remainingMs > 2_500) {
        const latestNews = await this.deps.newsRepo
          .listNewsItems({
            search: '',
            category: 'all',
            verifiedOnly: false,
            includeDismissed: false,
            limit: 1,
          })
          .catch(() => ({ items: [] as NewsIdeaRecord[], counts: {} }));
        const newestMs = latestNews.items[0]?.fetchedAt
          ? Date.parse(latestNews.items[0].fetchedAt)
          : 0;
        const staleThresholdMs = 20 * 3_600_000;
        if (!newestMs || now.getTime() - newestMs > staleThresholdMs) {
          report.newsRefreshed = await this.deps
            .refreshNewsIfStale(Math.max(2_000, remainingMs - 500))
            .catch(() => false);
        }
      }

      // Send 3-day / 1-day missing image reminders for upcoming scheduled posts
      await this.deps.sendMissingImageAlerts().catch(() => 0);

      report.durationMs = Math.max(1, Date.now() - startedMs);
      return report;
    } finally {
      const owner = await this.deps.redis.get<string>(lockKey).catch(() => null);
      if (owner === lockOwner) {
        await this.deps.redis.del(lockKey).catch(() => undefined);
      }
    }
  }
}

export const linkedinSchedulerService = new LinkedinSchedulerService();
