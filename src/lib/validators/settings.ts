import { z } from 'zod';
import { PORTFOLIO_SECTION_KEYS } from '@/constants/sections';
import { navigationConfigSchema } from '@/lib/validators/navigation';

export const socialPlatformSchema = z.enum([
  'github',
  'linkedin',
  'email',
  'x',
  'website',
  'youtube',
]);

export const socialLinkSchema = z.object({
  platform: socialPlatformSchema,
  label: z.string().trim().min(1).max(60),
  url: z.string().trim().min(1).max(500),
  visible: z.boolean().default(true),
});

export const seoSettingsSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(320),
  keywords: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  ogImage: z.string().trim().max(500).optional(),
  jobTitle: z.string().trim().min(2).max(120).default('Senior AI / Full Stack Engineer'),
});

export const sectionKeySchema = z.enum(PORTFOLIO_SECTION_KEYS);

export const publicSettingsSchema = z.object({
  siteName: z.string().trim().min(1).max(80),
  tagline: z.string().trim().min(1).max(220),
  socials: z.array(socialLinkSchema).max(12),
  sectionOrder: z.array(sectionKeySchema),
  sectionVisibility: z.record(sectionKeySchema, z.boolean()),
  activeSections: z.array(sectionKeySchema),
  seo: seoSettingsSchema,
  navigation: navigationConfigSchema.optional(),
  publicCalendarEnabled: z.boolean().optional(),
});

export type SocialPlatform = z.infer<typeof socialPlatformSchema>;
export type SocialLink = z.infer<typeof socialLinkSchema>;
export type SeoSettings = z.infer<typeof seoSettingsSchema>;
export type PublicSettingsDto = z.infer<typeof publicSettingsSchema>;
