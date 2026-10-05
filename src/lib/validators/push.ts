import { z } from 'zod';
import { PUSH_EVENT_TYPES } from '@/constants/push';

export const pushPreferencesSchema = z.record(z.enum(PUSH_EVENT_TYPES), z.boolean());

export const pushQuietHoursSchema = z.object({
  enabled: z.boolean().default(false),
  startHour: z.coerce.number().int().min(0).max(23).default(22),
  endHour: z.coerce.number().int().min(0).max(23).default(8),
  timezone: z.string().trim().min(2).max(80).default('Asia/Kolkata'),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(16).max(512),
    auth: z.string().min(8).max(256),
  }),
  deviceLabel: z.string().trim().min(1).max(120).optional().default('Admin Browser'),
  preferences: pushPreferencesSchema.optional(),
  quietHours: pushQuietHoursSchema.optional(),
});

export const pushUpdateSubscriptionSchema = z.object({
  deviceLabel: z.string().trim().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  preferences: pushPreferencesSchema.optional(),
  quietHours: pushQuietHoursSchema.partial().optional(),
});

export const pushTestSchema = z.object({
  subscriptionId: z.string().trim().max(120).optional(),
});
