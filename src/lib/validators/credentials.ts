import { z } from 'zod';
import {
  ACHIEVEMENT_CATEGORIES,
  CERTIFICATION_SORT_OPTIONS,
  EXPERIENCE_EMPLOYMENT_TYPES,
  TESTIMONIAL_RELATIONS,
} from '@/constants/credentials';

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'URL must use http:// or https://')
  .optional()
  .default('');

const optionalSafeImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || value.startsWith('/') || value.startsWith('https://'),
    'Image URL must be empty, a relative path, or an HTTPS URL',
  )
  .optional()
  .default('');

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid date string');

const optionalNullableIsoDateSchema = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '' || /^(present|current|ongoing|now)$/i.test(trimmed)) {
        return null;
      }
      return trimmed;
    }
    return value;
  },
  isoDateStringSchema.nullable().optional().default(null),
);

export const experiencePromotionSchema = z.object({
  level: z.string().trim().min(1).max(80),
  date: z.string().trim().min(2).max(40),
  note: z.string().trim().max(180).optional().default(''),
});

export const experienceTechnologySchema = z.object({
  name: z.string().trim().min(1).max(60),
  iconKey: z.string().trim().min(1).max(40).default('code'),
});

export const experienceItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  company: z.string().trim().min(2).max(120),
  logo: optionalSafeImageUrlSchema,
  role: z.string().trim().min(2).max(120),
  employmentType: z.enum(EXPERIENCE_EMPLOYMENT_TYPES).default('full-time'),
  location: z.string().trim().min(2).max(100),
  start: isoDateStringSchema,
  end: optionalNullableIsoDateSchema,
  summary: z.string().trim().min(10).max(1200),
  achievements: z.array(z.string().trim().min(4).max(320)).min(1).max(12),
  technologies: z.array(experienceTechnologySchema).max(20).default([]),
  projectsLinked: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  promotions: z.array(experiencePromotionSchema).max(10).default([]),
  companyUrl: optionalSafeUrlSchema,
  order: z.number().int().min(0).max(10000).default(0),
});

export const educationItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  institution: z.string().trim().min(2).max(140),
  degree: z.string().trim().min(2).max(120),
  field: z.string().trim().min(2).max(120),
  start: isoDateStringSchema,
  end: optionalNullableIsoDateSchema,
  grade: z.string().trim().max(60).optional().default(''),
  description: z.string().trim().min(6).max(1000),
  logo: optionalSafeImageUrlSchema,
  coursework: z.array(z.string().trim().min(1).max(80)).max(16).default([]),
  order: z.number().int().min(0).max(10000).default(0),
});

export const certificationItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(140),
  issuer: z.string().trim().min(2).max(100),
  issuerLogo: optionalSafeImageUrlSchema,
  issueDate: isoDateStringSchema,
  expiryDate: optionalNullableIsoDateSchema,
  credentialId: z.string().trim().max(120).optional().default(''),
  credentialUrl: optionalSafeUrlSchema,
  image: optionalSafeImageUrlSchema,
  skills: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  order: z.number().int().min(0).max(10000).default(0),
});

export const certificationQuerySchema = z.object({
  issuer: z.string().trim().max(100).optional(),
  sort: z.enum(CERTIFICATION_SORT_OPTIONS).optional().default('newest'),
});

export const achievementMetricSchema = z.object({
  value: z.string().trim().min(1).max(40),
  label: z.string().trim().min(2).max(80),
});

export const achievementItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().min(8).max(600),
  date: isoDateStringSchema,
  metric: achievementMetricSchema.nullable().optional().default(null),
  category: z.enum(ACHIEVEMENT_CATEGORIES).default('engineering'),
  image: optionalSafeImageUrlSchema,
  link: optionalSafeUrlSchema,
  order: z.number().int().min(0).max(10000).default(0),
});

export const achievementQuerySchema = z.object({
  category: z.enum(ACHIEVEMENT_CATEGORIES).optional(),
});

export const testimonialItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(2).max(100),
  role: z.string().trim().min(2).max(100),
  company: z.string().trim().min(2).max(100),
  avatar: optionalSafeImageUrlSchema,
  quote: z.string().trim().min(15).max(1200),
  rating: z.number().int().min(1).max(5).default(5),
  relation: z.enum(TESTIMONIAL_RELATIONS).default('colleague'),
  linkedinUrl: optionalSafeUrlSchema,
  featured: z.boolean().default(false),
  order: z.number().int().min(0).max(10000).default(0),
});

export const testimonialQuerySchema = z.object({
  featured: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
