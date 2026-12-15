import { CACHE_KEYS } from '@/constants/cache';
import {
  LINKEDIN_EXPIRING_THRESHOLD_DAYS,
  LINKEDIN_REMINDER_LEVELS_DAYS,
  TOKEN_HEALTH_CONCURRENCY_LIMIT,
  TOKEN_HEALTH_TIME_BUDGET_MS,
  type ConnectedAccountProvider,
  type ConnectedAccountStatus,
  type LinkedinReminderLevel,
} from '@/constants/connections';
import type { CronJobStatus } from '@/constants/dashboard';
import { NEWS_CRON_TIME_BUDGET_MS } from '@/constants/news';
import { sanitizeErrorMessage } from '@/lib/crypto';
import { getRedis } from '@/lib/redis';
import type { DailyCronBatchFilter } from '@/lib/validators/connections';
import { adminChatService } from '@/services/adminChat.service';
import {
  connectedAccountRepository,
  type ConnectedAccountWithSecrets,
} from '@/repositories/connected-account.repository';
import { newsService } from '@/services/news.service';
import {
  tokenService,
  type TokenAlertPayload,
  type TokenService,
} from '@/services/token.service';
import type {
  CronRunHistoryItem,
  CronTaskResult,
  TokenHealthCheckSummary,
} from '@/types/connections';

export interface TokenHealthServiceDeps {
  repository: typeof connectedAccountRepository;
  tokenSvc: Pick<
    TokenService,
    'getValidAccessToken' | 'refreshGoogleToken' | 'refreshLinkedInToken' | 'testConnection'
  >;
  redis: ReturnType<typeof getRedis>;
  now: () => Date;
  notifyAdmin: (payload: TokenAlertPayload) => Promise<void>;
  verifyGoogleProfile?: (accessToken: string) => Promise<{ email: string }>;
}

/**
 * Resolves the most urgent LinkedIn reminder threshold (14, 7, 3, 1, 0 days) triggered by
 * `daysRemaining`, or null if more than 14 days remain.
 */
export function resolveLinkedinReminderLevel(daysRemaining: number): LinkedinReminderLevel | null {
  if (daysRemaining <= 0) return 0;
  // LINKEDIN_REMINDER_LEVELS_DAYS = [14, 7, 3, 1, 0]; pick the smallest threshold >= daysRemaining
  const sortedAsc = [...LINKEDIN_REMINDER_LEVELS_DAYS].filter((d) => d > 0).sort((a, b) => a - b);
  for (const level of sortedAsc) {
    if (daysRemaining <= level) {
      return level;
    }
  }
  return null;
}

/**
 * Returns true if a reminder for `targetLevel` has NOT yet been sent at this or a more urgent level.
 * (Lower numbers are more urgent: 14 -> 7 -> 3 -> 1 -> 0.)
 */
export function shouldSendLinkedinReminder(
  lastReminderLevelSent: number | null,
  targetLevel: LinkedinReminderLevel,
): boolean {
  if (lastReminderLevelSent === null || lastReminderLevelSent === undefined) return true;
  return targetLevel < lastReminderLevelSent;
}

async function runWithConcurrencyLimit<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<boolean>,
): Promise<number> {
  let cursor = 0;
  let processed = 0;
  let stopped = false;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!stopped) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      const keepGoing = await worker(items[idx], idx);
      processed += 1;
      if (!keepGoing) {
        stopped = true;
        break;
      }
    }
  });

  await Promise.all(runners);
  return processed;
}

export class TokenHealthService {
  private readonly deps: TokenHealthServiceDeps;

  constructor(overrides?: Partial<TokenHealthServiceDeps>) {
    const svc = overrides?.tokenSvc ?? tokenService;
    this.deps = {
      repository: overrides?.repository ?? connectedAccountRepository,
      tokenSvc: svc,
      redis: overrides?.redis ?? getRedis(),
      now: overrides?.now ?? (() => new Date()),
      notifyAdmin: overrides?.notifyAdmin ?? (async (payload) => {
        // Delegate to tokenService's internal notification pipeline via dynamic import-free helper
        const { getEnv, getPublicSiteUrl } = await import('@/config/env');
        const { ADMIN_ROUTES } = await import('@/constants/routes');
        const { notificationRepository } = await import('@/repositories/notification.repository');
        const { isMailerConfigured, sendMail } = await import('@/lib/mailer');
        const { account, severity, heading, message, reason, daysRemaining } = payload;
        const reconnectPath = `${ADMIN_ROUTES.CONNECTIONS}?reconnect=${encodeURIComponent(account.id)}`;

        await notificationRepository
          .create({
            type: 'security',
            severity,
            title: heading,
            message,
            href: reconnectPath,
          })
          .catch(() => undefined);

        const recipient = getEnv().ADMIN_EMAIL;
        if (account.alertByEmail && recipient && isMailerConfigured()) {
          await sendMail({
            to: recipient,
            subject: `[Action Required] ${heading}`,
            template: 'token-expiring',
            data: {
              heading,
              message,
              providerLabel: account.provider === 'google' ? 'Google (Gmail)' : 'LinkedIn',
              accountLabel: account.email || account.name || account.externalId,
              statusLabel: account.status.replace('_', ' '),
              expiresAtLabel: account.accessTokenExpiresAt
                ? new Date(account.accessTokenExpiresAt).toUTCString()
                : null,
              daysRemaining: daysRemaining ?? null,
              reason: reason ?? account.lastError ?? null,
              reconnectUrl: `${getPublicSiteUrl()}${reconnectPath}`,
            },
          }).catch(() => undefined);
        }
      }),
      verifyGoogleProfile: overrides?.verifyGoogleProfile,
    };
  }

  /**
   * Checks health of all ConnectedAccounts with concurrency limit 3 and an 8-second overall
   * time budget (persisting Redis cursor on truncation so the next run resumes cleanly).
   */
  async runDailyTokenHealthCheck(options?: {
    timeBudgetMs?: number;
    concurrencyLimit?: number;
    recordCronRun?: boolean;
  }): Promise<TokenHealthCheckSummary> {
    const startedMs = Date.now();
    const timeBudgetMs = options?.timeBudgetMs ?? TOKEN_HEALTH_TIME_BUDGET_MS;
    const concurrencyLimit = options?.concurrencyLimit ?? TOKEN_HEALTH_CONCURRENCY_LIMIT;

    const allAccounts = await this.deps.repository.listAllWithSecrets();
    if (allAccounts.length === 0) {
      const emptySummary: TokenHealthCheckSummary = {
        checked: 0,
        refreshed: 0,
        healthy: 0,
        expiring: 0,
        needsReconnect: 0,
        errors: [],
        truncated: false,
        remainingCount: 0,
        durationMs: Math.max(1, Date.now() - startedMs),
      };
      if (options?.recordCronRun) {
        await this.deps.repository.recordCronRun({
          jobName: 'daily:token-health',
          status: 'success',
          ranAt: this.deps.now(),
          durationMs: emptySummary.durationMs,
          summary: 'No connected accounts configured yet.',
          tasks: [
            {
              name: 'token-health',
              status: 'success',
              durationMs: emptySummary.durationMs,
              summary: '0 accounts checked',
              errors: [],
            },
          ],
          errorCount: 0,
          lastError: null,
        });
      }
      return emptySummary;
    }

    const cursorKey = CACHE_KEYS.tokenHealthCursor();
    const rawCursor = await this.deps.redis.get<string | number>(cursorKey).catch(() => null);
    const startIdx = Math.max(0, Number(rawCursor ?? 0) || 0) % allAccounts.length;
    const ordered = [...allAccounts.slice(startIdx), ...allAccounts.slice(0, startIdx)];

    let checked = 0;
    let refreshed = 0;
    let healthy = 0;
    let expiring = 0;
    let needsReconnect = 0;
    let truncated = false;
    const errors: Array<{
      accountId: string;
      provider: ConnectedAccountProvider;
      email: string;
      message: string;
    }> = [];

    const processed = await runWithConcurrencyLimit(ordered, concurrencyLimit, async (account) => {
      if (Date.now() - startedMs >= timeBudgetMs) {
        truncated = true;
        return false;
      }

      checked += 1;
      try {
        if (account.provider === 'google') {
          await this.checkGoogleAccount(account);
          refreshed += 1;
          healthy += 1;
        } else {
          const outcome = await this.checkLinkedinAccount(account);
          if (outcome.refreshed) refreshed += 1;
          if (outcome.status === 'active') healthy += 1;
          else if (outcome.status === 'expiring') expiring += 1;
          else if (outcome.status === 'needs_reconnect' || outcome.status === 'revoked') {
            needsReconnect += 1;
          }
        }
      } catch (err) {
        const message = sanitizeErrorMessage(
          err instanceof Error ? err.message : 'Health check failed.',
        );
        const latest = await this.deps.repository.findByIdWithSecrets(account.id);
        if (latest?.status === 'needs_reconnect' || latest?.status === 'revoked') {
          needsReconnect += 1;
        }
        errors.push({
          accountId: account.id,
          provider: account.provider,
          email: account.email || account.name || account.externalId,
          message,
        });
      }

      if (Date.now() - startedMs >= timeBudgetMs) {
        truncated = true;
        return false;
      }
      return true;
    });

    const remainingCount = Math.max(0, ordered.length - processed);
    if (remainingCount > 0) {
      truncated = true;
      const nextCursor = (startIdx + processed) % allAccounts.length;
      await this.deps.redis
        .set(cursorKey, String(nextCursor), { ex: 60 * 60 * 48 })
        .catch(() => undefined);
    } else {
      await this.deps.redis.del(cursorKey).catch(() => undefined);
    }

    const summary: TokenHealthCheckSummary = {
      checked,
      refreshed,
      healthy,
      expiring,
      needsReconnect,
      errors,
      truncated,
      remainingCount,
      durationMs: Math.max(1, Date.now() - startedMs),
    };

    if (options?.recordCronRun) {
      const cronStatus: CronJobStatus =
        errors.length === 0 ? 'success' : errors.length < checked ? 'warning' : 'error';
      await this.deps.repository.recordCronRun({
        jobName: 'daily:token-health',
        status: cronStatus,
        ranAt: this.deps.now(),
        durationMs: summary.durationMs,
        summary: `Checked ${checked} account(s): ${healthy} healthy, ${expiring} expiring, ${needsReconnect} need reconnect, ${errors.length} error(s).`,
        tasks: [
          {
            name: 'token-health',
            status: cronStatus,
            durationMs: summary.durationMs,
            summary: `${checked} checked, ${refreshed} refreshed, ${healthy} healthy, ${expiring} expiring, ${needsReconnect} needs reconnect`,
            errors: errors.map((e) => `${e.provider}:${e.email} — ${e.message}`),
          },
        ],
        errorCount: errors.length,
        lastError: errors[0]?.message ?? null,
      });
    }

    return summary;
  }

  private async checkGoogleAccount(account: ConnectedAccountWithSecrets): Promise<void> {
    if (account.status === 'needs_reconnect' || account.status === 'revoked') {
      throw new Error(account.lastError || 'Account already marked needs_reconnect.');
    }
    const { accessToken } = await this.deps.tokenSvc.refreshGoogleToken(account);
    if (this.deps.verifyGoogleProfile) {
      await this.deps.verifyGoogleProfile(accessToken);
      await this.deps.repository.updateById(account.id, {
        lastHealthCheckAt: this.deps.now(),
        status: 'active',
        lastError: null,
      });
    } else {
      await this.deps.tokenSvc.testConnection(account.id);
    }
  }

  private async checkLinkedinAccount(
    account: ConnectedAccountWithSecrets,
  ): Promise<{ status: ConnectedAccountStatus; refreshed: boolean }> {
    const now = this.deps.now();

    // Partner apps with refresh_token can refresh seamlessly
    if (account.refreshTokenEnc) {
      await this.deps.tokenSvc.refreshLinkedInToken(account);
      await this.deps.repository.updateById(account.id, {
        lastHealthCheckAt: now,
        status: 'active',
        lastError: null,
      });
      return { status: 'active', refreshed: true };
    }

    const expiresMs = account.accessTokenExpiresAt ? Date.parse(account.accessTokenExpiresAt) : NaN;
    if (Number.isNaN(expiresMs)) {
      await this.deps.repository.updateById(account.id, {
        lastHealthCheckAt: now,
        status: 'needs_reconnect',
        lastError: 'Missing LinkedIn token expiration timestamp.',
      });
      return { status: 'needs_reconnect', refreshed: false };
    }

    const diffMs = expiresMs - now.getTime();
    const daysRemaining = diffMs <= 0 ? 0 : Math.ceil(diffMs / 86_400_000);
    const nextStatus: ConnectedAccountStatus =
      daysRemaining <= 0
        ? 'needs_reconnect'
        : daysRemaining <= LINKEDIN_EXPIRING_THRESHOLD_DAYS
          ? 'expiring'
          : 'active';

    const level = resolveLinkedinReminderLevel(daysRemaining);
    let nextReminderSent = account.lastReminderLevelSent;

    const updatedAccount =
      (await this.deps.repository.updateById(account.id, {
        lastHealthCheckAt: now,
        status: nextStatus,
        lastError:
          daysRemaining <= 0
            ? 'LinkedIn 60-day access token has expired. Reconnect to resume publishing.'
            : null,
      })) ?? { ...account, status: nextStatus };

    if (level !== null && shouldSendLinkedinReminder(account.lastReminderLevelSent, level)) {
      const isExpired = level === 0;
      const heading = isExpired
        ? `LinkedIn token expired (${account.name || account.email || 'LinkedIn'})`
        : `LinkedIn token expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`;
      const message = isExpired
        ? 'Your LinkedIn access token has expired today. Reconnect in Admin → Connections to resume direct and scheduled publishing.'
        : `Standard LinkedIn OAuth tokens expire after 60 days and cannot auto-refresh. Reconnect within ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} to avoid interruptions.`;

      await this.deps.notifyAdmin({
        account: updatedAccount,
        severity: isExpired || level <= 3 ? 'error' : 'warning',
        heading,
        message,
        daysRemaining,
      });

      nextReminderSent = level;
      await this.deps.repository.updateById(account.id, {
        lastReminderLevelSent: nextReminderSent,
      });
    }

    return { status: nextStatus, refreshed: false };
  }
}

export const tokenHealthService = new TokenHealthService();

export const DAILY_CRON_TASK_ORDER = [
  'token-health',
  'celebration-verify',
  'linkedin-ideas',
  'linkedin-generate',
  'linkedin-publish',
  'mailbox-cleanup',
  'learning-daily',
  'chatbot-retention',
  'linkedin-housekeeping',
  'backup-weekly',
] as const;

export type DailyCronTaskName = (typeof DAILY_CRON_TASK_ORDER)[number];
export type DailyCronTaskFilter = 'all' | DailyCronTaskName;

export const DAILY_CRON_BATCH_GROUPS: Record<
  Exclude<DailyCronBatchFilter, 'all'>,
  readonly DailyCronTaskName[]
> = {
  'batch-1': ['token-health', 'mailbox-cleanup', 'chatbot-retention', 'learning-daily'],
  'batch-2': [
    'celebration-verify',
    'linkedin-ideas',
    'linkedin-generate',
    'linkedin-publish',
    'linkedin-housekeeping',
  ],
  'batch-3': ['backup-weekly'],
};

export interface RunUnifiedDailyCronOptions {
  dryRun?: boolean;
  batch?: DailyCronBatchFilter;
  resumeFromCursor?: boolean;
  timeBudgetMs?: number;
  now?: Date;
}

const DAILY_CRON_LOCK_KEY = 'cron:daily:lock';
const DAILY_CRON_LOCK_TTL_SECONDS = 120;
const DAILY_CRON_SOFT_BUDGET_MS = 48_000;
const DAILY_CRON_RESERVE_MS = 3_000;

/**
 * Resolves the exact ordered list of daily cron tasks to execute for a given filter.
 */
export function resolveDailyCronTasks(
  task: DailyCronTaskFilter,
  now: Date = new Date(),
  batch: DailyCronBatchFilter = 'all',
): DailyCronTaskName[] {
  if (task !== 'all') {
    return [task];
  }
  const isWeeklyBackupDay = now.getUTCDay() === 0; // Sunday UTC
  if (batch !== 'all') {
    const allowed = new Set<DailyCronTaskName>(DAILY_CRON_BATCH_GROUPS[batch]);
    return DAILY_CRON_TASK_ORDER.filter((name) => allowed.has(name));
  }
  return DAILY_CRON_TASK_ORDER.filter((name) => name !== 'backup-weekly' || isWeeklyBackupDay);
}

/**
 * Shared daily cron orchestrator executed by BOTH `/api/cron/daily` (Vercel Cron with CRON_SECRET)
 * and `/api/admin/connections/run-daily` (Admin "Run daily job now" button).
 *
 * Enforces exact task order, distributed Redis lock, Wave-1 parallel batching + Wave-2 social
 * sequential pipeline within the 48s Vercel limit, dynamic remaining-time sub-budgets,
 * rolling Redis deferred-task cursor, cron switch enforcement, and zero-side-effect `dryRun` mode.
 */
export async function runUnifiedDailyCron(
  task: DailyCronTaskFilter = 'all',
  options: RunUnifiedDailyCronOptions = {},
): Promise<{
  task: string;
  batch: DailyCronBatchFilter;
  dryRun: boolean;
  skippedByLock: boolean;
  ranAt: string;
  durationMs: number;
  status: CronJobStatus;
  plannedTasks: DailyCronTaskName[];
  deferredTasks: DailyCronTaskName[];
  hasMoreBatches: boolean;
  tasks: CronTaskResult[];
  tokenHealth?: TokenHealthCheckSummary;
  cronRun: CronRunHistoryItem | null;
}> {
  const dryRun = Boolean(options.dryRun);
  const batch: DailyCronBatchFilter = options.batch ?? 'all';
  const resumeFromCursor = options.resumeFromCursor !== false;
  const ranAt = options.now ?? new Date();
  const startedMs = Date.now();
  const budgetMs = options.timeBudgetMs ?? DAILY_CRON_SOFT_BUDGET_MS;
  const executionCeilingMs = Math.max(2_000, budgetMs - DAILY_CRON_RESERVE_MS);
  const plannedTasks = resolveDailyCronTasks(task, ranAt, batch);

  if (dryRun) {
    const simulatedTasks: CronTaskResult[] = plannedTasks.map((name) => ({
      name,
      status: 'success',
      durationMs: 0,
      summary: `[dry-run] Planned execution for ${name} (no external side effects performed).`,
      errors: [],
    }));
    return {
      task,
      batch,
      dryRun: true,
      skippedByLock: false,
      ranAt: ranAt.toISOString(),
      durationMs: Math.max(1, Date.now() - startedMs),
      status: 'success',
      plannedTasks,
      deferredTasks: [],
      hasMoreBatches: false,
      tasks: simulatedTasks,
      cronRun: null,
    };
  }

  // Distributed Redis lock prevents duplicate concurrent invocations across retries/cron triggers
  const redis = getRedis();
  let lockAcquired = false;
  try {
    const existing = await redis.get<string>(DAILY_CRON_LOCK_KEY);
    if (existing) {
      return {
        task,
        batch,
        dryRun: false,
        skippedByLock: true,
        ranAt: ranAt.toISOString(),
        durationMs: Math.max(1, Date.now() - startedMs),
        status: 'warning',
        plannedTasks,
        deferredTasks: [],
        hasMoreBatches: false,
        tasks: [
          {
            name: 'daily-lock',
            status: 'warning',
            durationMs: 1,
            summary: 'Skipped because another daily cron execution is currently holding the lock.',
            errors: [],
          },
        ],
        cronRun: null,
      };
    }
    await redis.set(DAILY_CRON_LOCK_KEY, ranAt.toISOString(), {
      ex: DAILY_CRON_LOCK_TTL_SECONDS,
    });
    lockAcquired = true;
  } catch {
    // Proceed gracefully if Redis is transiently unavailable
  }

  // Load persisted deferred-task cursor if a prior daily run exceeded 48,000ms
  let prioritizedSet = new Set<DailyCronTaskName>();
  const cursorKey = CACHE_KEYS.dailyCronCursor();
  if (task === 'all' && batch === 'all' && resumeFromCursor) {
    try {
      const saved = await redis.get<string>(cursorKey);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (Array.isArray(parsed)) {
          prioritizedSet = new Set(
            parsed.filter((item): item is DailyCronTaskName =>
              (plannedTasks as readonly string[]).includes(String(item)),
            ),
          );
        }
      }
    } catch {
      prioritizedSet = new Set();
    }
  }

  const executionOrder: DailyCronTaskName[] =
    prioritizedSet.size > 0
      ? [
          ...plannedTasks.filter((t) => prioritizedSet.has(t)),
          ...plannedTasks.filter((t) => !prioritizedSet.has(t)),
        ]
      : plannedTasks;

  const { systemSettingsService } = await import('@/services/system-settings.service');

  const tasksByName = new Map<DailyCronTaskName, CronTaskResult>();
  let tokenHealthResult: TokenHealthCheckSummary | undefined;
  let totalErrors = 0;
  let firstError: string | null = null;
  const deferredTasks: DailyCronTaskName[] = [];

  const getRemainingMs = () => Math.max(0, executionCeilingMs - (Date.now() - startedMs));

  const recordTaskFailure = (taskName: DailyCronTaskName, err: unknown, tStart: number) => {
    const msg = sanitizeErrorMessage(err instanceof Error ? err.message : `${taskName} failed`);
    totalErrors += 1;
    if (!firstError) firstError = msg;
    tasksByName.set(taskName, {
      name: taskName,
      status: 'error',
      durationMs: Math.max(1, Date.now() - tStart),
      summary: `${taskName} failed`,
      errors: [msg],
    });
  };

  const executeSingleTask = async (taskName: DailyCronTaskName): Promise<void> => {
    const remainingMs = getRemainingMs();
    if (remainingMs < 1_000) {
      deferredTasks.push(taskName);
      tasksByName.set(taskName, {
        name: taskName,
        status: 'warning',
        durationMs: 0,
        summary: `Deferred to next batch: 48s time budget (${budgetMs}ms) reached.`,
        errors: [],
      });
      return;
    }

    const tStart = Date.now();
    try {
      switch (taskName) {
        case 'token-health': {
          tokenHealthResult = await tokenHealthService.runDailyTokenHealthCheck({
            timeBudgetMs: Math.min(8_000, remainingMs),
            recordCronRun: false,
          });
          const errList = tokenHealthResult.errors.map(
            (e) => `${e.provider} (${e.email}): ${e.message}`,
          );
          totalErrors += errList.length;
          if (!firstError && errList[0]) firstError = errList[0];

          tasksByName.set('token-health', {
            name: 'token-health',
            status:
              errList.length === 0
                ? 'success'
                : errList.length < Math.max(1, tokenHealthResult.checked)
                  ? 'warning'
                  : 'error',
            durationMs: tokenHealthResult.durationMs,
            summary: `Checked ${tokenHealthResult.checked}, refreshed ${tokenHealthResult.refreshed}, healthy ${tokenHealthResult.healthy}, expiring ${tokenHealthResult.expiring}, reconnect ${tokenHealthResult.needsReconnect}${tokenHealthResult.truncated ? ' (budget paused)' : ''}`,
            errors: errList,
          });
          break;
        }

        case 'celebration-verify': {
          const { celebrationVerifyService } = await import(
            '@/services/celebrationVerify.service'
          );
          const cel = await celebrationVerifyService.runDailyCelebrationVerificationCron(
            Math.min(12_000, remainingMs),
          );
          totalErrors += cel.errors.length;
          if (!firstError && cel.errors[0]) firstError = cel.errors[0];

          tasksByName.set('celebration-verify', {
            name: 'celebration-verify',
            status:
              cel.errors.length > 0
                ? 'error'
                : cel.needsReview > 0
                  ? 'warning'
                  : 'success',
            durationMs: cel.durationMs,
            summary: cel.reportLine,
            errors: cel.errors,
          });
          break;
        }

        case 'linkedin-ideas': {
          const enabled = await systemSettingsService.isCronEnabled('linkedinIdeas').catch(() => true);
          if (!enabled) {
            tasksByName.set('linkedin-ideas', {
              name: 'linkedin-ideas',
              status: 'idle',
              durationMs: 0,
              summary: 'Disabled in Admin → Settings.',
              errors: [],
            });
            break;
          }
          const newsSummary = await newsService.runDailyNewsCron(
            Math.min(NEWS_CRON_TIME_BUDGET_MS, Math.min(12_000, remainingMs)),
          );
          tasksByName.set('linkedin-ideas', {
            name: 'linkedin-ideas',
            status: 'success',
            durationMs: newsSummary.durationMs,
            summary: `Refreshed ${newsSummary.refreshedCategories.length} categories (${newsSummary.inserted} new, ${newsSummary.totalProcessed} processed)`,
            errors: [],
          });
          break;
        }

        case 'linkedin-generate': {
          const enabled = await systemSettingsService.isCronEnabled('linkedinPublish').catch(() => true);
          if (!enabled) {
            tasksByName.set('linkedin-generate', {
              name: 'linkedin-generate',
              status: 'idle',
              durationMs: 0,
              summary: 'Disabled in Admin → Settings.',
              errors: [],
            });
            break;
          }
          const { linkedinSchedulerService } = await import(
            '@/services/linkedinScheduler.service'
          );
          const gen = await linkedinSchedulerService.runTaskGenerateUpcomingPosts();
          totalErrors += gen.errors.length;
          if (!firstError && gen.errors[0]) firstError = gen.errors[0];

          tasksByName.set('linkedin-generate', {
            name: 'linkedin-generate',
            status:
              gen.errors.length > 0
                ? gen.created.length > 0
                  ? 'warning'
                  : 'error'
                : 'success',
            durationMs: gen.durationMs,
            summary: gen.skippedByLock
              ? 'Skipped (another generator worker active)'
              : `Evaluated ${gen.rulesEvaluated} rules: created ${gen.created.length}, skipped ${gen.skippedExisting} existing${gen.skippedBudget > 0 ? `, ${gen.skippedBudget} deferred by budget` : ''}`,
            errors: gen.errors,
          });
          break;
        }

        case 'linkedin-publish': {
          const enabled = await systemSettingsService.isCronEnabled('linkedinPublish').catch(() => true);
          if (!enabled) {
            tasksByName.set('linkedin-publish', {
              name: 'linkedin-publish',
              status: 'idle',
              durationMs: 0,
              summary: 'Disabled in Admin → Settings.',
              errors: [],
            });
            break;
          }
          const { linkedinSchedulerService } = await import(
            '@/services/linkedinScheduler.service'
          );
          const pub = await linkedinSchedulerService.runTaskPublishDuePosts();
          const errList = [
            ...pub.blocked.map((b) => `Blocked: ${b.title} — ${b.reason}`),
            ...pub.failed.map((f) => `Failed: ${f.title} — ${f.reason}`),
          ];
          totalErrors += errList.length;
          if (!firstError && errList[0]) firstError = errList[0];

          const summary = pub.killSwitchActive
            ? 'Kill switch active — publishing paused'
            : pub.skippedByLock
              ? 'Skipped (another publish worker active)'
              : `Checked ${pub.checked}: ${pub.posted.length} posted, ${pub.blocked.length} blocked, ${pub.failed.length} failed, ${pub.rolledOver.length} rolled, ${pub.skipped.length} skipped, ${pub.downgradedToReview.length} moved to review`;

          tasksByName.set('linkedin-publish', {
            name: 'linkedin-publish',
            status:
              pub.failed.length > 0 || pub.blocked.length > 0
                ? pub.posted.length > 0
                  ? 'warning'
                  : 'error'
                : pub.downgradedToReview.length > 0 || pub.skipped.length > 0
                  ? 'warning'
                  : 'success',
            durationMs: pub.durationMs,
            summary,
            errors: errList,
          });
          break;
        }

        case 'mailbox-cleanup': {
          const { MAILBOX_CRON_TIME_BUDGET_MS } = await import('@/constants/mailboxes');
          const { mailboxService } = await import('@/services/mailbox.service');
          const mb = await mailboxService.runScheduledCleanupCron(
            Math.min(MAILBOX_CRON_TIME_BUDGET_MS, Math.min(16_000, remainingMs)),
          );
          const totalTrashed = mb.runs.reduce((acc, r) => acc + r.trashed, 0);
          const totalDeleted = mb.runs.reduce((acc, r) => acc + r.deleted, 0);
          const errList = mb.runs.flatMap((r) => r.errors);
          totalErrors += errList.length;
          if (!firstError && errList[0]) firstError = errList[0];

          tasksByName.set('mailbox-cleanup', {
            name: 'mailbox-cleanup',
            status: errList.length > 0 ? 'warning' : 'success',
            durationMs: Math.max(1, Date.now() - tStart),
            summary:
              mb.skippedReason ??
              `Processed ${mb.processedPairs} pair(s) (${mb.remainingPairs} remaining): ${totalTrashed} trashed, ${totalDeleted} deleted`,
            errors: errList,
          });
          break;
        }

        case 'learning-daily': {
          const enabled = await systemSettingsService.isCronEnabled('learningDaily').catch(() => true);
          if (!enabled) {
            tasksByName.set('learning-daily', {
              name: 'learning-daily',
              status: 'idle',
              durationMs: 0,
              summary: 'Disabled in Admin → Settings.',
              errors: [],
            });
            break;
          }
          const { learningService } = await import('@/services/learning.service');
          const lrn = await learningService.generateDailyTopics({ force: false });
          tasksByName.set('learning-daily', {
            name: 'learning-daily',
            status: 'success',
            durationMs: Math.max(1, Date.now() - tStart),
            summary: lrn.reusedExisting
              ? `Reused ${lrn.todayTopics.length} topic(s) for ${lrn.dateKey}; ${lrn.dueReviewTopics.length} due for review`
              : `Generated ${lrn.created.length} topic(s) for ${lrn.dateKey}; ${lrn.dueReviewTopics.length} due for review`,
            errors: [],
          });
          break;
        }

        case 'chatbot-retention': {
          const [{ queryService }, maint] = await Promise.all([
            import('@/services/query.service'),
            adminChatService.runDailyChatMaintenance({
              timeBudgetMs: Math.min(8_000, remainingMs),
            }),
          ]);
          const replyDispatch = await queryService
            .processDueScheduledReplies({ timeBudgetMs: Math.min(5_000, getRemainingMs()) })
            .catch(() => ({ processed: 0, sent: 0, failed: 0, remaining: 0 }));

          const replyNote =
            replyDispatch.processed > 0
              ? `; scheduled email replies: ${replyDispatch.sent} sent/${replyDispatch.failed} failed`
              : '';

          tasksByName.set('chatbot-retention', {
            name: 'chatbot-retention',
            status: replyDispatch.failed > 0 ? 'warning' : 'success',
            durationMs: Math.max(maint.durationMs, Date.now() - tStart),
            summary: `Purged ${maint.deletedConversations} conv / ${maint.deletedMessages} msg (${maint.retentionDays}d), auto-closed ${maint.autoClosedConversations}, summarized ${maint.summarizedConversations}${maint.weeklyDigestSent ? ', sent Monday digest' : ''}${replyNote}`,
            errors: [],
          });
          break;
        }

        case 'linkedin-housekeeping': {
          const { linkedinSchedulerService } = await import(
            '@/services/linkedinScheduler.service'
          );
          const hk = await linkedinSchedulerService.runTaskHousekeeping();
          tasksByName.set('linkedin-housekeeping', {
            name: 'linkedin-housekeeping',
            status: 'success',
            durationMs: hk.durationMs,
            summary: hk.skippedByLock
              ? 'Skipped (lock active)'
              : `Marked ${hk.staleAutoDraftsSkipped} stale auto-draft(s) skipped${hk.newsRefreshed ? ', refreshed stale news cache' : ''}`,
            errors: [],
          });
          break;
        }

        case 'backup-weekly': {
          const { backupService } = await import('@/services/backup.service');
          const snap = await backupService.runCloudinarySnapshot('cron', 'cron:daily:weekly-backup');
          tasksByName.set('backup-weekly', {
            name: 'backup-weekly',
            status: snap.skipped ? 'idle' : 'success',
            durationMs: Math.max(1, Date.now() - tStart),
            summary: snap.skipped
              ? (snap.reason ?? 'Weekly backup skipped')
              : `Uploaded weekly snapshot (${snap.snapshot?.totalDocuments ?? 0} docs, ${snap.snapshot?.bytes ?? 0} bytes)`,
            errors: [],
          });
          break;
        }
      }
    } catch (err) {
      recordTaskFailure(taskName, err, tStart);
    }
  };

  try {
    // When running multiple tasks (`task === 'all'`), run Wave 1 (independent ops & emails)
    // concurrently so downstream tasks never get starved by serial I/O, then run dependent
    // Wave 2 social publishing + housekeeping tasks sequentially with remaining budget.
    if (task === 'all' && executionOrder.length > 1) {
      const wave1Independent = new Set<DailyCronTaskName>([
        'token-health',
        'celebration-verify',
        'mailbox-cleanup',
        'learning-daily',
        'chatbot-retention',
      ]);

      const wave1 = executionOrder.filter((t) => wave1Independent.has(t));
      const wave2 = executionOrder.filter((t) => !wave1Independent.has(t));

      if (wave1.length > 0) {
        await Promise.all(wave1.map((name) => executeSingleTask(name)));
      }
      for (const name of wave2) {
        await executeSingleTask(name);
      }
    } else {
      for (const name of executionOrder) {
        await executeSingleTask(name);
      }
    }

    if (task === 'all' && batch === 'all') {
      if (deferredTasks.length > 0) {
        await redis
          .set(cursorKey, JSON.stringify(deferredTasks), { ex: 60 * 60 * 24 })
          .catch(() => undefined);
      } else {
        await redis.del(cursorKey).catch(() => undefined);
      }
    }
  } finally {
    if (lockAcquired) {
      await redis.del(DAILY_CRON_LOCK_KEY).catch(() => undefined);
    }
  }

  const tasks = plannedTasks
    .map((name) => tasksByName.get(name))
    .filter((t): t is CronTaskResult => Boolean(t));

  const failedTasks = tasks.filter((t) => t.status === 'error').length;
  const warningTasks = tasks.filter((t) => t.status === 'warning').length;
  const overallStatus: CronJobStatus =
    failedTasks === tasks.length && tasks.length > 0
      ? 'error'
      : failedTasks > 0 || warningTasks > 0 || totalErrors > 0
        ? 'warning'
        : 'success';

  const durationMs = Math.max(1, Date.now() - startedMs);
  const summaryText = tasks.map((t) => `${t.name}: ${t.summary}`).join(' | ');
  const jobLabel = batch !== 'all' ? `daily:${batch}` : `daily:${task}`;

  const cronRun = await connectedAccountRepository.recordCronRun({
    jobName: jobLabel,
    status: overallStatus,
    ranAt,
    durationMs,
    summary: summaryText,
    tasks,
    errorCount: totalErrors,
    lastError: firstError,
  });

  if (task === 'all') {
    const okCount = tasks.filter((t) => t.status === 'success').length;
    const attentionCount = tasks.length - okCount;
    const summaryBody =
      attentionCount > 0
        ? `Daily run (${batch}) completed: ${okCount}/${tasks.length} tasks healthy, ${attentionCount} need attention.`
        : `Daily run (${batch}) completed cleanly across all ${tasks.length} scheduled tasks.`;
    void import('@/services/push.service')
      .then(({ pushService }) =>
        pushService.sendPush({
          eventType: 'daily_cron_summary',
          title: attentionCount > 0 ? 'Daily Cron Needs Attention' : 'Daily Cron Complete',
          body: summaryBody,
          url: '/admin/connections',
          tag: 'ag-daily-cron-summary',
        }),
      )
      .catch(() => undefined);
  }

  return {
    task,
    batch,
    dryRun: false,
    skippedByLock: false,
    ranAt: ranAt.toISOString(),
    durationMs,
    status: overallStatus,
    plannedTasks,
    deferredTasks,
    hasMoreBatches: deferredTasks.length > 0,
    tasks,
    tokenHealth: tokenHealthResult,
    cronRun,
  };
}
