import { z } from 'zod';
import {
  BULK_EMAIL_ACTIONS,
  CLEANUP_ACTIONS,
  MAILBOX_ACCOUNT_STATUSES,
  MAILBOX_CATEGORIES,
  MAILBOX_COLOR_TAGS,
  MAILBOX_HARD_CAP_DEFAULT,
  MAILBOX_HARD_CAP_MAX,
  MAILBOX_INBOX_PAGE_SIZE,
  MAILBOX_PROVIDERS,
} from '@/constants/mailboxes';

const colorTagValues = MAILBOX_COLOR_TAGS.map((c) => c.id) as [
  (typeof MAILBOX_COLOR_TAGS)[number]['id'],
  ...(typeof MAILBOX_COLOR_TAGS)[number]['id'][],
];

export const mailboxConnectSchema = z.object({
  provider: z.enum(MAILBOX_PROVIDERS).default('gmail'),
  email: z.string().trim().email(),
  displayName: z.string().trim().max(120).optional().default(''),
  avatarUrl: z.string().trim().url().optional().or(z.literal('')).default(''),
  scopes: z.array(z.string().trim().min(1)).min(1),
  permanentDeleteOptIn: z.boolean().optional().default(false),
  colorTag: z.enum(colorTagValues).optional(),
  refreshToken: z.string().trim().min(10).optional(),
  accessToken: z.string().trim().min(10).optional(),
});

export const mailboxAccountPatchSchema = z.object({
  colorTag: z.enum(colorTagValues).optional(),
  permanentDeleteOptIn: z.boolean().optional(),
  status: z.enum(MAILBOX_ACCOUNT_STATUSES).optional(),
});

export const mailboxMessagesQuerySchema = z.object({
  accountIds: z.string().trim().optional().default(''),
  q: z.string().trim().max(400).optional().default(''),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  hasAttachment: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  category: z.enum([...MAILBOX_CATEGORIES, 'all']).optional().default('all'),
  olderThanDays: z.coerce.number().int().min(0).max(3650).optional().default(0),
  sender: z.string().trim().max(160).optional().default(''),
  pageTokens: z.string().trim().optional().default(''),
  limit: z.coerce.number().int().min(5).max(50).optional().default(MAILBOX_INBOX_PAGE_SIZE),
});

export const mailboxBulkActionSchema = z.object({
  action: z.enum(BULK_EMAIL_ACTIONS),
  labelName: z.string().trim().max(80).optional(),
  items: z
    .array(
      z.object({
        accountId: z.string().trim().min(1),
        messageId: z.string().trim().min(1),
      }),
    )
    .min(1)
    .max(100),
});

export const cleanupRuleConditionsSchema = z.object({
  fromContains: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  fromDomains: z
    .array(z.string().trim().toLowerCase().min(2).max(120))
    .max(40)
    .default([]),
  subjectContains: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  categories: z.array(z.enum(MAILBOX_CATEGORIES)).max(5).default([]),
  hasLabel: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  olderThanDays: z.number().int().min(0).max(3650).default(30),
  unreadOnly: z.boolean().default(false),
  excludeStarred: z.boolean().default(true),
  excludeImportant: z.boolean().default(true),
  excludeSenders: z
    .array(z.string().trim().toLowerCase().min(2).max(160))
    .max(100)
    .default([]),
});

export const cleanupRuleCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  accountIds: z.array(z.string().trim().min(1)).max(30).default([]),
  allAccounts: z.boolean().default(true),
  enabled: z.boolean().default(true),
  conditions: cleanupRuleConditionsSchema,
  action: z.enum(CLEANUP_ACTIONS).default('trash'),
  maxPerRun: z.number().int().min(1).max(MAILBOX_HARD_CAP_MAX).default(50),
  dryRun: z.boolean().default(true),
});

export const cleanupRulePatchSchema = cleanupRuleCreateSchema.partial();

export const cleanupRunFilterSchema = z.object({
  accountId: z.string().trim().optional().default(''),
  ruleId: z.string().trim().optional().default(''),
  dryRun: z.enum(['all', 'true', 'false']).optional().default('all'),
  hasErrors: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  limit: z.coerce.number().int().min(1).max(100).optional().default(40),
});

export const mailboxAutomationSettingsSchema = z.object({
  killSwitch: z.boolean().default(false),
  hardCapPerRun: z.number().int().min(1).max(MAILBOX_HARD_CAP_MAX).default(MAILBOX_HARD_CAP_DEFAULT),
  sendSummaryEmail: z.boolean().default(true),
  summaryEmailTo: z.string().trim().email().optional().or(z.literal('')).default(''),
});

export const mailboxAutomationSettingsPatchSchema = mailboxAutomationSettingsSchema.partial();

export const DEFAULT_MAILBOX_AUTOMATION_SETTINGS = mailboxAutomationSettingsSchema.parse({});
