import { z } from 'zod';
import {
  CONNECTED_ACCOUNT_PROVIDERS,
  CONNECTED_ACCOUNT_STATUSES,
  LINKEDIN_REMINDER_LEVELS_DAYS,
} from '@/constants/connections';
import { CRON_JOB_STATUSES } from '@/constants/dashboard';

export const connectedAccountProviderSchema = z.enum(CONNECTED_ACCOUNT_PROVIDERS);
export const connectedAccountStatusSchema = z.enum(CONNECTED_ACCOUNT_STATUSES);

export const connectedAccountPatchSchema = z.object({
  alertByEmail: z.boolean().optional(),
});

export const googleOAuthStartQuerySchema = z.object({
  origin: z.string().trim().max(260).optional(),
  loginHint: z.string().trim().email().max(180).optional(),
  reconnectAccountId: z.string().trim().max(80).optional(),
  permanentDeleteOptIn: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const linkedinOAuthStartQuerySchema = z.object({
  origin: z.string().trim().max(260).optional(),
  reconnectAccountId: z.string().trim().max(80).optional(),
});

export const DAILY_CRON_TASK_NAMES = [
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

export const DAILY_CRON_BATCH_FILTERS = ['all', 'batch-1', 'batch-2', 'batch-3'] as const;
export type DailyCronBatchFilter = (typeof DAILY_CRON_BATCH_FILTERS)[number];

export const runDailyJobBodySchema = z.object({
  task: z.enum(['all', ...DAILY_CRON_TASK_NAMES]).optional().default('all'),
  batch: z.enum(DAILY_CRON_BATCH_FILTERS).optional().default('all'),
  dryRun: z.boolean().optional().default(false),
  resumeFromCursor: z.boolean().optional().default(true),
});

export const connectedAccountDtoSchema = z.object({
  id: z.string(),
  provider: connectedAccountProviderSchema,
  externalId: z.string(),
  email: z.string(),
  name: z.string(),
  avatar: z.string(),
  scopes: z.array(z.string()),
  hasRefreshToken: z.boolean(),
  accessTokenExpiresAt: z.string().nullable(),
  refreshTokenExpiresAt: z.string().nullable(),
  daysUntilExpiry: z.number().int().nullable(),
  status: connectedAccountStatusSchema,
  lastRefreshAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  lastHealthCheckAt: z.string().nullable(),
  lastError: z.string().nullable(),
  refreshFailureCount: z.number().int().min(0),
  tokenVersion: z.number().int().min(1),
  alertByEmail: z.boolean(),
  lastReminderLevelSent: z
    .number()
    .int()
    .refine(
      (n) => (LINKEDIN_REMINDER_LEVELS_DAYS as readonly number[]).includes(n),
      'Invalid reminder level',
    )
    .nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const cronTaskResultSchema = z.object({
  name: z.string(),
  status: z.enum(CRON_JOB_STATUSES),
  durationMs: z.number().int().min(0),
  summary: z.string(),
  errors: z.array(z.string()),
});

export const cronRunHistoryItemSchema = z.object({
  id: z.string(),
  jobName: z.string(),
  status: z.enum(CRON_JOB_STATUSES),
  ranAt: z.string(),
  durationMs: z.number().int().min(0),
  summary: z.string(),
  errorCount: z.number().int().min(0),
  lastError: z.string().nullable(),
  tasks: z.array(cronTaskResultSchema),
});

export const connectionHealthSummarySchema = z.object({
  total: z.number().int().min(0),
  active: z.number().int().min(0),
  expiring: z.number().int().min(0),
  needsReconnect: z.number().int().min(0),
  revoked: z.number().int().min(0),
  error: z.number().int().min(0),
  attentionCount: z.number().int().min(0),
});

export const connectionsOverviewResponseSchema = z.object({
  accounts: z.array(connectedAccountDtoSchema),
  summary: connectionHealthSummarySchema,
  cronHistory: z.array(cronRunHistoryItemSchema),
  oauthConfigured: z.object({
    google: z.boolean(),
    linkedin: z.boolean(),
  }),
  redirectUris: z.object({
    google: z.string(),
    linkedin: z.string(),
  }),
});

export const tokenHealthCheckSummarySchema = z.object({
  checked: z.number().int().min(0),
  refreshed: z.number().int().min(0),
  healthy: z.number().int().min(0),
  expiring: z.number().int().min(0),
  needsReconnect: z.number().int().min(0),
  errors: z.array(
    z.object({
      accountId: z.string(),
      provider: connectedAccountProviderSchema,
      email: z.string(),
      message: z.string(),
    }),
  ),
  truncated: z.boolean(),
  remainingCount: z.number().int().min(0),
  durationMs: z.number().int().min(0),
});
