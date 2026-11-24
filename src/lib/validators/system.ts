import { z } from 'zod';
import { AI_PROVIDERS, AI_TASKS } from '@/constants/ai';
import { PORTFOLIO_SECTION_KEYS } from '@/constants/sections';
import {
  BACKUP_COLLECTIONS,
  CRON_JOB_KEYS,
  SEO_PAGE_KEYS,
  TRACK_EVENT_TYPES,
} from '@/constants/system';
import { navigationConfigSchema } from '@/lib/validators/navigation';
import { socialLinkSchema } from '@/lib/validators/settings';

// 1. AI Hub Validators
export const aiTestKeySchema = z.object({
  provider: z.enum(AI_PROVIDERS),
  keyIndex: z.coerce.number().int().min(0).max(20),
});

export const aiResetCooldownSchema = z.object({
  provider: z.enum(AI_PROVIDERS),
  keyIndex: z.coerce.number().int().min(0).max(20),
});

export const aiTaskConfigItemSchema = z.object({
  providers: z.array(z.enum(AI_PROVIDERS)).min(1).max(3),
  modelOverride: z.string().trim().max(120).default(''),
  temperature: z.coerce.number().min(0).max(2).default(0.4),
  maxTokens: z.coerce.number().int().min(128).max(16_000).default(1500),
});

export const aiRoutingUpdateSchema = z.object({
  cooldownMinutes: z.coerce.number().int().min(1).max(120).optional(),
  tasks: z.record(z.enum(AI_TASKS), aiTaskConfigItemSchema),
});

export const aiPromptUpdateSchema = z.object({
  task: z.enum(AI_TASKS),
  systemPrompt: z.string().trim().min(10, 'System prompt must be at least 10 characters.').max(8000),
  note: z.string().trim().max(240).optional().default('Updated via Prompt Library'),
});

export const aiPromptRevertSchema = z.object({
  task: z.enum(AI_TASKS),
  version: z.coerce.number().int().min(1),
});

export const aiPlaygroundSchema = z.object({
  task: z.enum(AI_TASKS),
  prompt: z.string().trim().min(2, 'Enter a test prompt.').max(6000),
  systemOverride: z.string().trim().max(8000).optional(),
  temperature: z.coerce.number().min(0).max(2).optional(),
  maxTokens: z.coerce.number().int().min(64).max(8000).optional(),
});

// 2. Media Library Validators
export const mediaUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(140).optional(),
  folder: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-_]+$/i, 'Folder name may only contain letters, numbers, hyphens, and underscores.')
    .optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  alt: z.string().trim().max(240).optional(),
});

// 3. SEO Validators
export const pageSeoEntrySchema = z.object({
  pageKey: z.enum(SEO_PAGE_KEYS),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(320),
  ogImage: z.string().trim().max(500).default(''),
  canonical: z.string().trim().max(500).default(''),
  twitterCard: z.enum(['summary', 'summary_large_image']).default('summary_large_image'),
  robotsIndex: z.boolean().default(true),
  robotsFollow: z.boolean().default(true),
});

export const seoJsonLdPersonSchema = z.object({
  name: z.string().trim().min(2).max(120),
  jobTitle: z.string().trim().min(2).max(160),
  url: z.string().trim().max(400).default(''),
  image: z.string().trim().max(500).default(''),
  email: z.string().trim().max(160).default(''),
  description: z.string().trim().max(400).default(''),
  worksFor: z.string().trim().max(120).default(''),
  addressLocality: z.string().trim().max(120).default(''),
  sameAs: z.array(z.string().trim().max(400)).max(12).default([]),
  knowsAbout: z.array(z.string().trim().min(1).max(80)).max(25).default([]),
});

export const seoRobotsConfigSchema = z.object({
  allowIndexing: z.boolean().default(true),
  disallowPaths: z.array(z.string().trim().min(1).max(120)).max(25).default(['/admin', '/api/admin']),
  customRules: z.string().trim().max(1000).default(''),
});

export const updateSeoConfigSchema = z.object({
  global: z.object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().min(10).max(320),
    keywords: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
    ogImage: z.string().trim().max(500).default('/opengraph-image'),
    canonicalBase: z.string().trim().max(300).default(''),
    twitterCard: z.enum(['summary', 'summary_large_image']).default('summary_large_image'),
    twitterHandle: z.string().trim().max(60).default(''),
    jobTitle: z.string().trim().min(2).max(120).default('Senior AI / Full Stack Engineer'),
  }),
  pages: z.array(pageSeoEntrySchema).max(10),
  jsonLd: seoJsonLdPersonSchema,
  robots: seoRobotsConfigSchema,
});

// 4. Analytics Validators
export const analyticsDateQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  days: z.coerce.number().int().min(1).max(365).optional().default(30),
  eventType: z.enum([...TRACK_EVENT_TYPES, 'all'] as const).optional().default('all'),
});

// 5. Backup Validators
export const backupExportQuerySchema = z.object({
  collections: z.array(z.enum(BACKUP_COLLECTIONS)).optional(),
});

export const backupImportPayloadSchema = z.object({
  dryRun: z.boolean().default(true),
  mode: z.enum(['merge', 'replace']).default('merge'),
  collections: z.array(z.enum(BACKUP_COLLECTIONS)).optional(),
  backup: z.object({
    schemaVersion: z.string().trim().min(1).max(20),
    exportedAt: z.string().trim().min(1).max(60),
    app: z.string().trim().max(80).optional(),
    collections: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  }),
});

export const backupScheduleUpdateSchema = z.object({
  weeklyEnabled: z.boolean(),
  retentionCount: z.coerce.number().int().min(1).max(52).default(8),
});

export const backupSeedSchema = z.object({
  collections: z.array(z.enum(BACKUP_COLLECTIONS)).optional(),
  overwriteExisting: z.boolean().default(false),
});

// 6. Audit Log Query Validator
export const auditQuerySchema = z.object({
  action: z.string().trim().max(80).optional(),
  outcome: z.enum(['all', 'success', 'failure']).optional().default('all'),
  entity: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(25),
});

// 7. System Settings Validators
export const cronSwitchesSchema = z.record(z.enum(CRON_JOB_KEYS), z.boolean());

export const pwaSettingsSchema = z.object({
  appName: z.string().trim().min(2).max(80),
  shortName: z.string().trim().min(2).max(24),
  themeColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex color like #0B1220'),
  backgroundColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex color like #070B14'),
  installBannerEnabled: z.boolean().default(true),
  offlineMessage: z.string().trim().min(5).max(320),
});

export const updateSystemSettingsSchema = z.object({
  siteName: z.string().trim().min(1).max(80).optional(),
  tagline: z.string().trim().min(1).max(240).optional(),
  contactEmail: z.string().trim().email().or(z.literal('')).optional(),
  availability: z.string().trim().max(180).optional(),
  socials: z.array(socialLinkSchema).max(12).optional(),
  sectionOrder: z.array(z.enum(PORTFOLIO_SECTION_KEYS)).optional(),
  sectionVisibility: z.record(z.enum(PORTFOLIO_SECTION_KEYS), z.boolean()).optional(),
  themeDefault: z.enum(['dark', 'light', 'system']).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(500).optional(),
  sessionDurationDays: z.coerce.number().int().min(1).max(30).optional(),
  cronSwitches: cronSwitchesSchema.optional(),
  backupSchedule: backupScheduleUpdateSchema.optional(),
  navigation: navigationConfigSchema.optional(),
  pwa: pwaSettingsSchema.partial().optional(),
});

export const twoFactorActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('setup') }),
  z.object({
    action: z.literal('verify'),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit authenticator code.'),
  }),
  z.object({
    action: z.literal('disable'),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter your current 6-digit code to disable 2FA.'),
  }),
]);

export const testSmtpSchema = z.object({
  recipientEmail: z.string().trim().email('Enter a valid destination email address.'),
});

export const dangerZoneActionSchema = z.object({
  action: z.enum(['flush_cache', 'clear_analytics', 'reset_ai_cooldowns']),
  confirmationText: z.string().trim().min(1),
});
