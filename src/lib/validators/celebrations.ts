import { z } from 'zod';
import {
  CELEBRATION_CALENDAR_SYSTEMS,
  CELEBRATION_CATEGORIES,
  CELEBRATION_DEFAULT_AUTHORITY,
  CELEBRATION_KINDS,
  CELEBRATION_OCCURRENCE_STATUSES,
  CELEBRATION_POST_ON_OPTIONS,
  CELEBRATION_RULE_TYPES,
  CELEBRATION_VERIFIED_BY,
} from '@/constants/celebrations';

export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const CELEBRATION_KEY_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const celebrationFixedSchema = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});

export const celebrationRuleSchema = z.object({
  type: z.enum(CELEBRATION_RULE_TYPES),
  month: z.number().int().min(1).max(12).optional(),
  weekday: z.number().int().min(0).max(6).optional(),
  n: z.number().int().min(-1).max(5).optional(),
  dayOfYear: z.number().int().min(1).max(366).optional(),
  baseKey: z.string().trim().min(1).max(80).optional(),
  offsetDays: z.number().int().min(-365).max(365).optional(),
});

export const celebrationVariableInfoSchema = z.object({
  calendarSystem: z.enum(CELEBRATION_CALENDAR_SYSTEMS).default('hindu-lunar'),
  authority: z.string().trim().min(2).max(160).default(CELEBRATION_DEFAULT_AUTHORITY),
  searchHints: z.array(z.string().trim().min(1).max(100)).max(12).default([]),
  regionNotes: z.string().trim().max(500).default(''),
});

export const celebrationObservanceSchema = z.object({
  label: z.string().trim().min(1).max(80),
  offsetDays: z.number().int().min(-14).max(14),
});

export const celebrationPostPolicySchema = z.object({
  postOn: z.enum(CELEBRATION_POST_ON_OPTIONS).default('day'),
  leadDays: z.number().int().min(0).max(30).default(3),
  tone: z.string().trim().max(240).default('Warm, authentic, concise'),
  avoidTopics: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
});

export const celebrationImageHintsSchema = z.object({
  motifs: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  mood: z.string().trim().max(160).default('refined, modern, minimal'),
  avoid: z.array(z.string().trim().min(1).max(140)).max(12).default([]),
});

export const celebrationDayBaseSchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(80)
    .regex(CELEBRATION_KEY_REGEX, 'Key must be a lowercase hyphenated slug'),
  title: z.string().trim().min(2).max(160),
  category: z.enum(CELEBRATION_CATEGORIES).default('custom'),
  kind: z.enum(CELEBRATION_KINDS),
  fixed: celebrationFixedSchema.optional(),
  rule: celebrationRuleSchema.optional(),
  variableInfo: celebrationVariableInfoSchema.optional(),
  observances: z.array(celebrationObservanceSchema).max(6).default([]),
  summary: z.string().trim().min(4).max(600),
  postPolicy: celebrationPostPolicySchema.default({
    postOn: 'day',
    leadDays: 3,
    tone: 'Warm, authentic, concise',
    avoidTopics: [],
  }),
  imageHints: celebrationImageHintsSchema.default({
    motifs: [],
    mood: 'refined, modern, minimal',
    avoid: [],
  }),
  regions: z.array(z.string().trim().min(1).max(20)).max(10).default(['IN']),
  active: z.boolean().default(true),
  isBuiltIn: z.boolean().default(false),
});

export const celebrationDayCreateSchema = celebrationDayBaseSchema.superRefine((data, ctx) => {
  if (data.kind === 'fixed' && !data.fixed) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['fixed'],
      message: 'Fixed celebrations require month and day.',
    });
  }
  if (data.kind === 'computed' && !data.rule) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['rule'],
      message: 'Computed celebrations require a calculation rule.',
    });
  }
  if (data.kind === 'computed' && data.rule) {
    if (
      data.rule.type === 'nth-weekday' &&
      (data.rule.month === undefined ||
        data.rule.weekday === undefined ||
        data.rule.n === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rule'],
        message: 'nth-weekday rule requires month, weekday, and n.',
      });
    }
    if (data.rule.type === 'day-of-year' && data.rule.dayOfYear === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rule'],
        message: 'day-of-year rule requires dayOfYear (1-366).',
      });
    }
    if (
      data.rule.type === 'offset-from' &&
      (!data.rule.baseKey || data.rule.offsetDays === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rule'],
        message: 'offset-from rule requires baseKey and offsetDays.',
      });
    }
  }
});

export const celebrationDayUpdateSchema = celebrationDayBaseSchema
  .omit({ key: true, isBuiltIn: true })
  .partial();

export const celebrationImportSchema = z.object({
  items: z.array(celebrationDayCreateSchema).min(1).max(100),
  overwriteExisting: z.boolean().default(false),
});

export const celebrationVerifyRequestSchema = z.object({
  year: z.number().int().min(2020).max(2100).optional(),
  force: z.boolean().default(false),
});

export const celebrationOverrideSchema = z.object({
  date: z.string().regex(DATE_KEY_REGEX, 'Date must be YYYY-MM-DD').optional(),
  reason: z.string().trim().min(3).max(300).default('Admin manual date verification'),
  lockedByAdmin: z.boolean().default(true),
  unlockOnly: z.boolean().default(false),
});

export const celebrationListQuerySchema = z.object({
  kind: z.enum([...CELEBRATION_KINDS, 'all']).optional().default('all'),
  category: z.enum([...CELEBRATION_CATEGORIES, 'all']).optional().default('all'),
  status: z.enum([...CELEBRATION_OCCURRENCE_STATUSES, 'all']).optional().default('all'),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  active: z.enum(['all', 'true', 'false']).optional().default('all'),
  search: z.string().trim().max(120).optional().default(''),
});

export const celebrationPublicQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

export const celebrationOccurrenceSourceSchema = z.object({
  url: z.string().url(),
  domain: z.string().trim().min(1).max(140),
  titleSnippet: z.string().trim().max(300).default(''),
  dateFound: z.string().regex(DATE_KEY_REGEX),
  checkedAt: z.string(),
});

export const celebrationChangeLogItemSchema = z.object({
  at: z.string(),
  from: z.string().nullable(),
  to: z.string(),
  reason: z.string().max(400),
  by: z.enum(CELEBRATION_VERIFIED_BY),
});
