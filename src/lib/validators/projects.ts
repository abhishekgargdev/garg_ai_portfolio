import { z } from 'zod';
import {
  PROJECT_DEMO_VIDEO_TYPES,
  PROJECT_GALLERY_MEDIA_TYPES,
  PROJECT_SORT_OPTIONS,
  PROJECT_TYPES,
  PROJECTS_DEFAULT_PAGE_SIZE,
  PROJECTS_MAX_PAGE_SIZE,
} from '@/constants/projects';

const safeAssetPathOrUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/') ||
      val.startsWith('https://') ||
      val.startsWith('http://'),
    { message: 'Must be a relative path or http(s) URL' },
  );

export const projectCoverSchema = z.object({
  url: safeAssetPathOrUrlSchema.refine((val) => val.length > 0, {
    message: 'Cover image URL is required',
  }),
  publicId: z.string().trim().max(240).optional().default(''),
});

export const projectTechItemSchema = z.object({
  name: z.string().trim().min(1, 'Technology name is required').max(64),
  iconKey: z.string().trim().min(1, 'Technology iconKey is required').max(64),
  category: z.string().trim().min(1, 'Technology category is required').max(64),
});

export const projectContributionSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().min(4).max(1200),
  impact: z.string().trim().max(400).optional().default(''),
});

export const projectArchitectureSchema = z.object({
  summary: z.string().trim().max(2400).optional().default(''),
  diagramImage: safeAssetPathOrUrlSchema.optional().default(''),
});

export const projectChallengeSchema = z.object({
  challenge: z.string().trim().min(4).max(1000),
  solution: z.string().trim().min(4).max(1200),
});

export const projectMetricSchema = z.object({
  label: z.string().trim().min(1).max(100),
  value: z.string().trim().min(1).max(80),
});

export const projectGalleryItemSchema = z.object({
  type: z.enum(PROJECT_GALLERY_MEDIA_TYPES).default('image'),
  url: safeAssetPathOrUrlSchema.refine((val) => val.length > 0, {
    message: 'Gallery item URL is required',
  }),
  caption: z.string().trim().max(240).optional().default(''),
});

export const projectDemoVideoSchema = z.object({
  type: z.enum(PROJECT_DEMO_VIDEO_TYPES),
  url: z
    .string()
    .trim()
    .url('Demo video URL must be valid')
    .max(500),
});

export const projectFaqSchema = z.object({
  question: z.string().trim().min(3).max(240),
  answer: z.string().trim().min(3).max(2000),
});

export const projectTestimonialSchema = z.object({
  name: z.string().trim().min(2).max(100),
  role: z.string().trim().min(2).max(120),
  company: z.string().trim().max(120).optional().default(''),
  quote: z.string().trim().min(10).max(1000),
});

export const projectSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters')
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain lowercase letters, numbers, and hyphens');

export const projectInputSchema = z.object({
  title: z.string().trim().min(2, 'Project title is required').max(140),
  slug: projectSlugSchema,
  type: z.enum(PROJECT_TYPES),
  tagline: z.string().trim().min(4, 'Tagline is required').max(220),
  status: z.enum(['draft', 'published']).default('published'),
  featured: z.boolean().default(false),
  order: z.number().int().min(0).max(500).default(0),
  cover: projectCoverSchema,
  startDate: z.string().trim().min(4).max(32),
  endDate: z.string().trim().max(32).nullable().optional().default(null),
  company: z.string().trim().max(120).optional().default(''),
  clientOrDomain: z.string().trim().max(120).optional().default(''),
  projectUrl: safeAssetPathOrUrlSchema.nullable().optional().default(null),
  repoUrl: safeAssetPathOrUrlSchema.nullable().optional().default(null),
  techStack: z.array(projectTechItemSchema).max(40).default([]),
  tags: z.array(z.string().trim().min(1).max(48)).max(20).default([]),

  // Optional rich detail content
  overview: z.string().trim().max(12000).optional().default(''),
  problemStatement: z.string().trim().max(4000).optional().default(''),
  myRole: z.string().trim().max(160).optional().default(''),
  responsibilities: z.array(z.string().trim().min(2).max(400)).max(20).optional().default([]),
  contributions: z.array(projectContributionSchema).max(20).optional().default([]),
  architecture: projectArchitectureSchema.nullable().optional().default(null),
  keyFeatures: z.array(z.string().trim().min(2).max(280)).max(20).optional().default([]),
  challenges: z.array(projectChallengeSchema).max(20).optional().default([]),
  metrics: z.array(projectMetricSchema).max(16).optional().default([]),
  teamSize: z.string().trim().max(80).optional().default(''),
  duration: z.string().trim().max(80).optional().default(''),
  learnings: z.array(z.string().trim().min(2).max(400)).max(20).optional().default([]),
  futureImprovements: z.array(z.string().trim().min(2).max(400)).max(20).optional().default([]),
  gallery: z.array(projectGalleryItemSchema).max(24).optional().default([]),
  demoVideo: projectDemoVideoSchema.nullable().optional().default(null),
  faqs: z.array(projectFaqSchema).max(20).optional().default([]),
  testimonials: z.array(projectTestimonialSchema).max(10).optional().default([]),
});

export const projectSchema = projectInputSchema.extend({
  id: z.string().trim().min(1).max(120),
});

export const projectsListQuerySchema = z.object({
  type: z.enum(['all', ...PROJECT_TYPES]).optional().default('all'),
  tag: z.string().trim().max(64).optional(),
  tech: z.string().trim().max(64).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(PROJECT_SORT_OPTIONS).optional().default('featured'),
  featured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PROJECTS_MAX_PAGE_SIZE)
    .optional()
    .default(PROJECTS_DEFAULT_PAGE_SIZE),
});
