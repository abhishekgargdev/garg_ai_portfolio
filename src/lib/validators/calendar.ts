import { z } from 'zod';
import {
  CALENDAR_COLOR_KEYS,
  CALENDAR_EVENT_TYPES,
  CALENDAR_FILTER_VISIBILITIES,
  CALENDAR_VIEWS,
  CUSTOM_EVENT_TYPES,
  PUBLIC_SAFE_CALENDAR_TYPES,
} from '@/constants/calendar';
import { dateKeySchema } from '@/lib/validators/linkedin';

function isPublicHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

const optionalSafeLinkSchema = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .default('')
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/') ||
      val.startsWith('#') ||
      isPublicHttpsUrl(val),
    'Link must be a relative path or valid public HTTPS URL',
  );

function parseCommaList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .flatMap((v) => String(v).split(','))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export const calendarQuerySchema = z
  .object({
    from: dateKeySchema,
    to: dateKeySchema,
    types: z
      .preprocess(parseCommaList, z.array(z.enum(CALENDAR_EVENT_TYPES)).max(20))
      .optional()
      .default([]),
    statuses: z
      .preprocess(parseCommaList, z.array(z.string().trim().min(1).max(40)).max(20))
      .optional()
      .default([]),
    sources: z
      .preprocess(parseCommaList, z.array(z.string().trim().min(1).max(60)).max(20))
      .optional()
      .default([]),
    tags: z
      .preprocess(parseCommaList, z.array(z.string().trim().min(1).max(40)).max(20))
      .optional()
      .default([]),
    q: z.string().trim().max(160).optional().default(''),
    visibilityFilter: z.enum(CALENDAR_FILTER_VISIBILITIES).optional().default('all'),
    onlyAttention: z
      .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
      .transform((v) => v === true || v === 'true' || v === '1')
      .optional()
      .default(false),
  })
  .refine((data) => data.from <= data.to, {
    message: 'Start date (from) must be on or before end date (to).',
    path: ['to'],
  });

export const calendarSummaryQuerySchema = z
  .object({
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    types: z
      .preprocess(parseCommaList, z.array(z.enum(CALENDAR_EVENT_TYPES)).max(20))
      .optional()
      .default([]),
  })
  .refine((data) => Boolean(data.year || (data.from && data.to)), {
    message: 'Provide either a year or both from and to dates.',
  });

export const calendarEventCreateSchema = z
  .object({
    title: z.string().trim().min(2, 'Title is required').max(160),
    description: z.string().trim().max(2000).optional().default(''),
    date: dateKeySchema,
    endDate: dateKeySchema.nullable().optional().default(null),
    allDay: z.boolean().optional().default(true),
    type: z.enum(CUSTOM_EVENT_TYPES).optional().default('custom'),
    tags: z
      .array(z.string().trim().min(1).max(40))
      .max(12)
      .optional()
      .default([]),
    link: optionalSafeLinkSchema,
    isPublic: z.boolean().optional().default(false),
    color: z.enum(CALENDAR_COLOR_KEYS).optional().default('teal'),
  })
  .refine((data) => !data.endDate || data.endDate >= data.date, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  });

export const calendarEventUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    date: dateKeySchema.optional(),
    endDate: dateKeySchema.nullable().optional(),
    allDay: z.boolean().optional(),
    type: z.enum(CUSTOM_EVENT_TYPES).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    link: optionalSafeLinkSchema.optional(),
    isPublic: z.boolean().optional(),
    color: z.enum(CALENDAR_COLOR_KEYS).optional(),
  })
  .refine((data) => !data.date || !data.endDate || data.endDate >= data.date, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  });

export const calendarRescheduleSchema = z.object({
  sourceModel: z.enum(['LinkedinPost', 'CalendarEvent']),
  sourceId: z.string().trim().min(1).max(120),
  targetDate: dateKeySchema,
});

export const calendarPresetCreateSchema = z.object({
  name: z.string().trim().min(2, 'Preset name is required').max(60),
  types: z.array(z.enum(CALENDAR_EVENT_TYPES)).max(20).default([]),
  statuses: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  visibility: z.enum(CALENDAR_FILTER_VISIBILITIES).default('all'),
  onlyAttention: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
});

export const calendarSettingsPatchSchema = z.object({
  publicEnabled: z.boolean().optional(),
  publicTypes: z.array(z.enum(PUBLIC_SAFE_CALENDAR_TYPES)).max(12).optional(),
  timezone: z.string().trim().min(2).max(80).optional(),
});

export const generateDayPostSchema = z.object({
  date: dateKeySchema,
  extraContext: z.string().trim().max(500).optional().default(''),
});

export const calendarViewSchema = z.enum(CALENDAR_VIEWS);
