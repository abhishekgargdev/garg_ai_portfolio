import { z } from 'zod';
import {
  ANALYTICS_RANGES,
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPES,
} from '@/constants/dashboard';

export const analyticsRangeSchema = z.enum(ANALYTICS_RANGES).default('30d');

export const analyticsQuerySchema = z.object({
  range: analyticsRangeSchema.optional().default('30d'),
});

export const notificationCreateSchema = z.object({
  type: z.enum(NOTIFICATION_TYPES),
  severity: z.enum(NOTIFICATION_SEVERITIES).default('info'),
  title: z.string().trim().min(2).max(140),
  message: z.string().trim().min(2).max(400),
  href: z
    .string()
    .trim()
    .max(240)
    .refine((val) => val === '' || val.startsWith('/'), 'Notification link must be an internal path')
    .optional()
    .default(''),
});

export const notificationMarkReadSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    markAll: z.boolean().optional(),
  })
  .refine((data) => Boolean(data.markAll) || Boolean(data.id), {
    message: 'Provide either a notification id or markAll: true',
  });

export const quickReplySchema = z.object({
  subject: z.string().trim().min(2, 'Subject is required').max(180),
  message: z.string().trim().min(10, 'Reply must be at least 10 characters').max(4000),
});

export type AnalyticsQueryInput = z.infer<typeof analyticsQuerySchema>;
export type NotificationCreateInput = z.infer<typeof notificationCreateSchema>;
export type NotificationMarkReadInput = z.infer<typeof notificationMarkReadSchema>;
export type QuickReplyInput = z.infer<typeof quickReplySchema>;
