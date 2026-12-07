import { z } from 'zod';
import {
  CONTENT_IDEA_SOURCE_TYPES,
  CONTENT_PLAN_RECURRENCE_KINDS,
  CONTENT_PLAN_SOURCE_POLICIES,
  LINKEDIN_CANONICAL_POST_TYPES,
  LINKEDIN_CTA_STYLES,
  LINKEDIN_EMOJI_LEVELS,
  LINKEDIN_MAX_HASHTAGS,
  LINKEDIN_MAX_POST_CHARS,
  LINKEDIN_POST_LANGUAGES,
  LINKEDIN_POST_LENGTHS,
  LINKEDIN_POST_SOURCE_KINDS,
  LINKEDIN_POST_STATUSES,
  LINKEDIN_POST_TONES,
  LINKEDIN_POST_TYPES,
  LINKEDIN_SCHEDULER_DEFAULTS,
  TARGET_COMPANY_STATUSES,
  TARGET_PRIORITIES,
} from '@/constants/linkedin';
import { MISSING_IMAGE_POLICIES } from '@/constants/linkedin-images';
import { linkedinPostImageConfigSchema } from '@/lib/validators/linkedin-images';
import { isSafePublicHttpsUrl } from '@/lib/url-safety';

const optionalPublicHttpsUrl = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .default('')
  .refine(
    (val) => val === '' || isSafePublicHttpsUrl(val),
    'Must be a valid public HTTPS URL',
  );

export const dateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const mediaRefSchema = z.object({
  assetId: z.string().trim().max(120).default(''),
  url: z
    .string()
    .trim()
    .max(1000)
    .refine((val) => isSafePublicHttpsUrl(val), 'Media URL must be a valid public HTTPS URL'),
  alt: z.string().trim().max(240).default(''),
});

export const postSourceSchema = z.object({
  kind: z.enum(LINKEDIN_POST_SOURCE_KINDS).default('manual'),
  refId: z.string().trim().max(120).nullable().optional().default(null),
});

export const postResultsSchema = z.object({
  impressions: z.coerce.number().int().min(0).max(50_000_000).default(0),
  reactions: z.coerce.number().int().min(0).max(5_000_000).default(0),
  comments: z.coerce.number().int().min(0).max(1_000_000).default(0),
  reposts: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

export const linkedinSettingsPatchSchema = z.object({
  approvalRequired: z.boolean(),
});

export const contentIdeasQuerySchema = z.object({
  sourceType: z.enum(CONTENT_IDEA_SOURCE_TYPES).optional(),
  used: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(160).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const generateLinkedinPostSchema = z
  .object({
    ideaId: z.string().trim().max(80).optional(),
    customTopic: z.string().trim().max(1200).optional(),
    sourceUrl: optionalPublicHttpsUrl,
    sourceTitle: z.string().trim().max(240).optional().default(''),
    sourceSummary: z.string().trim().max(1600).optional().default(''),
    targetCompanyId: z.string().trim().max(80).optional(),
    postType: z.enum(LINKEDIN_POST_TYPES).default('insight'),
    tone: z.enum(LINKEDIN_POST_TONES).default('professional'),
    length: z.enum(LINKEDIN_POST_LENGTHS).default('medium'),
    language: z.enum(LINKEDIN_POST_LANGUAGES).default('English'),
    hashtagCount: z.coerce.number().int().min(0).max(LINKEDIN_MAX_HASHTAGS).default(3),
    emojiLevel: z.enum(LINKEDIN_EMOJI_LEVELS).default('light'),
    ctaStyle: z.enum(LINKEDIN_CTA_STYLES).default('question'),
  })
  .refine((data) => Boolean(data.ideaId || data.customTopic?.trim() || data.targetCompanyId), {
    message: 'Select a content idea, a target company, or provide a custom topic',
    path: ['customTopic'],
  });

export const linkedinPostCreateSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(160),
  hook: z.string().trim().max(320).default(''),
  body: z
    .string()
    .trim()
    .min(10, 'Post content is too short')
    .max(LINKEDIN_MAX_POST_CHARS, `Post cannot exceed ${LINKEDIN_MAX_POST_CHARS} characters`),
  hashtags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(40)
        .transform((tag) => (tag.startsWith('#') ? tag : `#${tag.replace(/\s+/g, '')}`)),
    )
    .max(LINKEDIN_MAX_HASHTAGS, `At most ${LINKEDIN_MAX_HASHTAGS} hashtags allowed`)
    .default([]),
  imageIdea: z.string().trim().max(400).default(''),
  postType: z.enum(LINKEDIN_POST_TYPES).default('insight'),
  tone: z.enum(LINKEDIN_POST_TONES).default('professional'),
  length: z.enum(LINKEDIN_POST_LENGTHS).default('medium'),
  language: z.enum(LINKEDIN_POST_LANGUAGES).default('English'),
  ctaStyle: z.enum(LINKEDIN_CTA_STYLES).default('question'),
  status: z.enum(LINKEDIN_POST_STATUSES).default('draft'),
  approved: z.boolean().default(false),
  autopilot: z.boolean().default(false),
  verifiedSources: z.boolean().default(false),
  scheduledDate: dateKeySchema.nullable().optional().default(null),
  preferredTime: z.string().trim().max(40).nullable().optional().default(null),
  scheduledFor: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(
      (val) => !val || !Number.isNaN(Date.parse(val)),
      'Invalid schedule date/time',
    ),
  graceDays: z.coerce
    .number()
    .int()
    .min(0)
    .max(30)
    .default(LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS),
  mediaUrl: optionalPublicHttpsUrl,
  mediaAlt: z.string().trim().max(240).default(''),
  media: z.array(mediaRefSchema).max(4).default([]),
  image: linkedinPostImageConfigSchema.optional(),
  linkUrl: optionalPublicHttpsUrl,
  linkTitle: z.string().trim().max(180).default(''),
  linkDescription: z.string().trim().max(320).default(''),
  source: postSourceSchema.default({ kind: 'manual', refId: null }),
  sourceIdeaId: z.string().trim().max(80).nullable().optional().default(null),
  targetCompanyId: z.string().trim().max(80).nullable().optional().default(null),
  articleId: z.string().trim().max(80).nullable().optional().default(null),
  planRuleId: z.string().trim().max(80).nullable().optional().default(null),
  createdReason: z.string().trim().max(300).optional().default(''),
  notes: z.string().trim().max(2000).default(''),
  suggestedMentions: z.array(z.string().trim().max(120)).max(6).default([]),
  impressions: z.coerce.number().int().min(0).max(50_000_000).default(0),
  reactions: z.coerce.number().int().min(0).max(5_000_000).default(0),
  comments: z.coerce.number().int().min(0).max(1_000_000).default(0),
  results: postResultsSchema.optional(),
});

export const linkedinPostUpdateSchema = linkedinPostCreateSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });

export const linkedinSchedulePostSchema = z.object({
  scheduledDate: dateKeySchema,
  preferredTime: z.string().trim().max(40).nullable().optional(),
  autopilot: z.boolean().optional(),
  approve: z.boolean().optional().default(true),
  allowDuplicateOverride: z.boolean().optional().default(false),
});

export const linkedinApprovePostSchema = z.object({
  scheduledDate: dateKeySchema.optional(),
  preferredTime: z.string().trim().max(40).nullable().optional(),
  autopilot: z.boolean().optional(),
});

export const linkedinRejectPostSchema = z.object({
  reason: z.string().trim().max(300).optional().default(''),
});

export const linkedinBulkScheduleSchema = z.object({
  postIds: z.array(z.string().trim().min(1).max(80)).min(1).max(30),
  startDate: dateKeySchema,
  weekdays: z
    .array(z.coerce.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .default([1, 2, 3, 4, 5]),
  preferredTime: z.string().trim().max(40).nullable().optional().default('09:00 AM IST'),
  autopilot: z.boolean().optional().default(false),
});

export const contentPlanRecurrenceSchema = z.object({
  kind: z.enum(CONTENT_PLAN_RECURRENCE_KINDS).default('weekly'),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).max(7).default([]),
  dayOfMonth: z.coerce.number().int().min(1).max(31).nullable().optional().default(null),
  dates: z.array(dateKeySchema).max(31).default([]),
});

export const contentPlanRuleCreateSchema = z.object({
  name: z.string().trim().min(2, 'Rule name is required').max(120),
  enabled: z.boolean().default(true),
  type: z.enum(LINKEDIN_CANONICAL_POST_TYPES).default('news'),
  recurrence: contentPlanRecurrenceSchema,
  category: z.string().trim().max(80).default('tech-ai'),
  topicHints: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  tone: z.enum(LINKEDIN_POST_TONES).default('professional'),
  language: z.enum(LINKEDIN_POST_LANGUAGES).default('English'),
  autopilot: z.boolean().default(false),
  maxPerWeek: z.coerce.number().int().min(1).max(7).default(2),
  leadDays: z.coerce.number().int().min(0).max(30).default(3),
  sourcePolicy: z.enum(CONTENT_PLAN_SOURCE_POLICIES).default('verified-news-only'),
});

export const contentPlanRuleUpdateSchema = contentPlanRuleCreateSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });

export const schedulerSettingsSchema = z.object({
  timezone: z.string().trim().min(2).max(64).default(LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE),
  approvalRequiredDefault: z.boolean().default(LINKEDIN_SCHEDULER_DEFAULTS.APPROVAL_REQUIRED_DEFAULT),
  autopilotTypes: z.array(z.enum(LINKEDIN_CANONICAL_POST_TYPES)).max(9).default([]),
  globalKillSwitch: z.boolean().default(false),
  maxPostsPerDay: z.coerce.number().int().min(1).max(5).default(LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_DAY),
  maxPostsPerWeek: z.coerce.number().int().min(1).max(21).default(LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_WEEK),
  minHoursBetweenPosts: z.coerce
    .number()
    .int()
    .min(0)
    .max(168)
    .default(LINKEDIN_SCHEDULER_DEFAULTS.MIN_HOURS_BETWEEN_POSTS),
  quietDates: z.array(dateKeySchema).max(60).default([]),
  graceDays: z.coerce.number().int().min(0).max(30).default(LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS),
  generationWindowDays: z.coerce
    .number()
    .int()
    .min(1)
    .max(30)
    .default(LINKEDIN_SCHEDULER_DEFAULTS.GENERATION_WINDOW_DAYS),
  requireVerifiedSources: z.boolean().default(LINKEDIN_SCHEDULER_DEFAULTS.REQUIRE_VERIFIED_SOURCES),
  blockedWords: z.array(z.string().trim().min(1).max(80)).max(60).default([...LINKEDIN_SCHEDULER_DEFAULTS.BLOCKED_WORDS]),
  retryLimit: z.coerce.number().int().min(1).max(10).default(LINKEDIN_SCHEDULER_DEFAULTS.RETRY_LIMIT),
  missingImagePolicy: z.enum(MISSING_IMAGE_POLICIES).default('block-and-alert'),
  missingImageWaitDays: z.coerce.number().int().min(1).max(14).default(2),
});

export const schedulerSettingsPatchSchema = schedulerSettingsSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one setting to update',
  });

export const reviewQueueActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve'),
    postId: z.string().trim().min(1).max(80),
    scheduledDate: dateKeySchema.optional(),
    preferredTime: z.string().trim().max(40).nullable().optional(),
    autopilot: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('reject'),
    postId: z.string().trim().min(1).max(80),
    reason: z.string().trim().max(300).optional().default(''),
  }),
  z.object({
    action: z.literal('regenerate'),
    postId: z.string().trim().min(1).max(80),
    instruction: z.string().trim().min(3, 'Enter a short regeneration instruction').max(600),
  }),
]);

export const articleCreateSchema = z.object({
  title: z.string().trim().min(4, 'Article title is required').max(180),
  excerpt: z.string().trim().min(10, 'Short excerpt is required').max(400),
  content: z.string().trim().min(30, 'Article content is required').max(40_000),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
  coverImage: optionalPublicHttpsUrl,
  status: z.enum(['draft', 'published']).default('draft'),
});

export const articleUpdateSchema = articleCreateSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });

export const profileSyncChecklistSchema = z.object({
  completedIds: z.array(z.string().trim().min(1).max(80)).max(50),
});

export const targetContactSchema = z.object({
  id: z.string().trim().max(80).optional(),
  name: z.string().trim().min(1, 'Contact name is required').max(100),
  role: z.string().trim().max(120).default(''),
  linkedinUrl: optionalPublicHttpsUrl,
  note: z.string().trim().max(600).default(''),
});

export const targetCreateSchema = z.object({
  company: z.string().trim().min(2, 'Company name is required').max(120),
  website: optionalPublicHttpsUrl,
  linkedinUrl: optionalPublicHttpsUrl,
  careersUrl: optionalPublicHttpsUrl,
  rolesOfInterest: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  techStack: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  priority: z.enum(TARGET_PRIORITIES).default('medium'),
  status: z.enum(TARGET_COMPANY_STATUSES).default('watching'),
  notes: z.string().max(4000).default(''),
  contacts: z.array(targetContactSchema).max(25).default([]),
  rssFeeds: z
    .array(
      z
        .string()
        .trim()
        .refine((url) => isSafePublicHttpsUrl(url), 'RSS feed must be a valid public HTTPS URL'),
    )
    .max(5)
    .default([]),
});

export const targetUpdateSchema = targetCreateSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });

export const targetOutreachSchema = z.object({
  contactName: z.string().trim().max(100).optional().default(''),
  contactRole: z.string().trim().max(120).optional().default(''),
  targetRole: z.string().trim().max(120).optional().default(''),
  angle: z.string().trim().max(400).optional().default(''),
});

export const targetBulkImportSchema = z.object({
  items: z
    .array(z.unknown())
    .min(1, 'Provide at least one target company object')
    .max(100, 'At most 100 target companies can be imported in one request'),
  skipDuplicates: z.boolean().optional().default(true),
  dryRun: z.boolean().optional().default(false),
});
