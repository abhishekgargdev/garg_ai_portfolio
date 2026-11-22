import { z } from 'zod';
import { TRACK_EVENT_TYPES } from '@/constants/system';

export const deviceTypeSchema = z.enum(['mobile', 'tablet', 'desktop']);

export const trackPageViewSchema = z.object({
  eventType: z.enum(TRACK_EVENT_TYPES).optional().default('page_view'),
  path: z
    .string()
    .trim()
    .min(1, 'path is required')
    .max(300)
    .refine((value) => value.startsWith('/'), {
      message: 'path must start with /',
    }),
  referrer: z.string().trim().max(500).optional().default(''),
  deviceType: deviceTypeSchema,
  meta: z.record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean()])).optional().default({}),
});

export type DeviceType = z.infer<typeof deviceTypeSchema>;
export type TrackPageViewInput = z.infer<typeof trackPageViewSchema>;
