import { z } from 'zod';
import { JOURNEY_MILESTONE_TYPES } from '@/constants/journey';

const safeImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || value.startsWith('/') || value.startsWith('https://'),
    'Image URL must be a relative path or HTTPS URL',
  );

export const journeyMilestoneTypeSchema = z.enum(JOURNEY_MILESTONE_TYPES);

export const journeyImageSchema = z.object({
  url: safeImageUrlSchema.refine((v) => v.length > 0, 'Image URL is required'),
  publicId: z.string().trim().max(240).optional().default(''),
  alt: z.string().trim().min(1).max(200),
  caption: z.string().trim().max(280).optional().default(''),
});

export const journeyItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  period: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(140),
  story: z.string().trim().min(10).max(4000),
  milestoneType: journeyMilestoneTypeSchema,
  image: journeyImageSchema.nullable().optional().default(null),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  order: z.number().int().min(0).max(10000).default(0),
});

export const journeyListQuerySchema = z.object({
  milestoneType: journeyMilestoneTypeSchema.optional(),
});
