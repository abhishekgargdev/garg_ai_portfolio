import { z } from 'zod';
import { HERO_SOCIAL_PLATFORMS, ORBIT_TECH_ICON_KEYS } from '@/constants/hero';

export const profileImageSchema = z.object({
  url: z.string().trim().min(1).max(600),
  publicId: z.string().trim().max(300).default(''),
  alt: z.string().trim().min(2).max(180),
});

export const profileResumeSchema = z.object({
  url: z.string().trim().max(600).default(''),
  publicId: z.string().trim().max(300).default(''),
  enabled: z.boolean().default(true),
});

export const profileSocialSchema = z.object({
  platform: z.enum(HERO_SOCIAL_PLATFORMS),
  url: z.string().trim().min(1).max(500),
  icon: z.string().trim().min(1).max(60),
});

export const orbitTechSchema = z.object({
  name: z.string().trim().min(1).max(40),
  iconKey: z.enum(ORBIT_TECH_ICON_KEYS),
  color: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'color must be a valid hex value'),
});

export const profileAvailabilitySchema = z.object({
  status: z.enum(['open', 'busy']),
  label: z.string().trim().min(2).max(80),
});

export const profileCtaSchema = z.object({
  label: z.string().trim().min(1).max(60),
  href: z.string().trim().min(1).max(300),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  headline: z.string().trim().min(2).max(120),
  roles: z.array(z.string().trim().min(1).max(60)).min(1).max(16),
  typewriterLines: z.array(z.string().trim().min(4).max(200)).min(1).max(10),
  profileImage: profileImageSchema,
  resume: profileResumeSchema,
  socials: z.array(profileSocialSchema).max(10),
  orbitTech: z.array(orbitTechSchema).max(16),
  availability: profileAvailabilitySchema,
  ctaPrimary: profileCtaSchema,
  ctaSecondary: profileCtaSchema,
});

export type ProfileImage = z.infer<typeof profileImageSchema>;
export type ProfileResume = z.infer<typeof profileResumeSchema>;
export type ProfileSocial = z.infer<typeof profileSocialSchema>;
export type OrbitTech = z.infer<typeof orbitTechSchema>;
export type ProfileAvailability = z.infer<typeof profileAvailabilitySchema>;
export type ProfileCta = z.infer<typeof profileCtaSchema>;
export type ProfileDto = z.infer<typeof profileSchema>;
