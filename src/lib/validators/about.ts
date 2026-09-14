import { z } from 'zod';
import { ABOUT_STRENGTH_ICON_KEYS } from '@/constants/about';

export const aboutHighlightSchema = z.object({
  label: z.string().trim().min(1).max(60),
  value: z.number().finite().nonnegative(),
  suffix: z.string().trim().max(12).default(''),
});

export const aboutStrengthSchema = z.object({
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(6).max(240),
  icon: z.enum(ABOUT_STRENGTH_ICON_KEYS).default('code'),
});

export const aboutImageSchema = z.object({
  url: z.string().trim().min(1).max(600),
  publicId: z.string().trim().max(300).default(''),
  alt: z.string().trim().min(2).max(180),
});

export const aboutSchema = z.object({
  summary: z.string().trim().min(20).max(4000),
  highlights: z.array(aboutHighlightSchema).min(1).max(8),
  strengths: z.array(aboutStrengthSchema).min(1).max(8),
  currentFocus: z.array(z.string().trim().min(2).max(100)).max(12).default([]),
  location: z.string().trim().min(2).max(120),
  languages: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  image: aboutImageSchema.optional(),
  funFacts: z.array(z.string().trim().min(4).max(200)).max(10).default([]),
});

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Must be a valid ISO date string',
  });

export const careerPeriodSchema = z.object({
  company: z.string().trim().min(1).max(100),
  role: z.string().trim().min(1).max(120),
  start: isoDateStringSchema,
  end: isoDateStringSchema.nullable(),
  relevant: z.boolean().default(true),
});

export const careerClockLabelsSchema = z.object({
  sectionEyebrow: z.string().trim().min(1).max(60).default('LIVE TENURE'),
  sectionTitle: z.string().trim().min(2).max(80).default('Experience in motion'),
  sectionSubtitle: z
    .string()
    .trim()
    .max(220)
    .default('Real-time tenure calculated from verified employment intervals, counting overlaps once.'),
  totalTitle: z.string().trim().min(2).max(80).default('Total Experience'),
  relevantTitle: z.string().trim().min(2).max(80).default('Relevant Experience'),
  cardEyebrow: z.string().trim().min(1).max(40).default('LIVE TENURE'),
});

export const careerClockSchema = z.object({
  careerStartDate: isoDateStringSchema,
  periods: z.array(careerPeriodSchema).min(1).max(30),
  customLabels: careerClockLabelsSchema.default({
    sectionEyebrow: 'LIVE TENURE',
    sectionTitle: 'Experience in motion',
    sectionSubtitle:
      'Real-time tenure calculated from verified employment intervals, counting overlaps once.',
    totalTitle: 'Total Experience',
    relevantTitle: 'Relevant Experience',
    cardEyebrow: 'LIVE TENURE',
  }),
});

export type AboutHighlight = z.infer<typeof aboutHighlightSchema>;
export type AboutStrength = z.infer<typeof aboutStrengthSchema>;
export type AboutImage = z.infer<typeof aboutImageSchema>;
export type AboutDto = z.infer<typeof aboutSchema>;
export type CareerPeriod = z.infer<typeof careerPeriodSchema>;
export type CareerClockLabels = z.infer<typeof careerClockLabelsSchema>;
export type CareerClockDto = z.infer<typeof careerClockSchema>;
