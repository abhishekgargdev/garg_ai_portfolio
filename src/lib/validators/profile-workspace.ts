import { z } from 'zod';
import { ABOUT_STRENGTH_ICON_KEYS } from '@/constants/about';
import { HERO_SOCIAL_PLATFORMS, ORBIT_TECH_ICON_KEYS } from '@/constants/hero';
import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  PORTFOLIO_SECTION_KEYS,
  type PortfolioSectionKey,
} from '@/constants/sections';
import type { AboutData, CareerClockData } from '@/types/about';
import type { ProfileData } from '@/types/profile';

const portfolioSectionKeySchema = z.enum(PORTFOLIO_SECTION_KEYS);

const optionalUrlOrPathSchema = z
  .string()
  .trim()
  .max(600)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/') ||
      val.startsWith('http://') ||
      val.startsWith('https://') ||
      val.startsWith('mailto:') ||
      val.startsWith('TODO-VERIFY'),
    { message: 'Must be a valid URL, mailto link, or relative path' },
  );

const isoOrDateInputSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Must be a valid date (YYYY-MM-DD or ISO timestamp)',
  });

export const profileWorkspaceSocialSchema = z.object({
  platform: z.enum(HERO_SOCIAL_PLATFORMS).default('github'),
  url: optionalUrlOrPathSchema.refine((v) => v.length > 0, 'URL is required'),
  icon: z.string().trim().min(1, 'Icon is required').max(60).default('github'),
});

export const profileWorkspaceOrbitSchema = z.object({
  name: z.string().trim().min(1, 'Tech name is required').max(40),
  iconKey: z.enum(ORBIT_TECH_ICON_KEYS).default('react'),
  color: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Color must be a valid hex value (e.g. #14B8A6)')
    .default('#14B8A6'),
});

export const profileWorkspaceHighlightSchema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(60),
  value: z.coerce.number().finite().nonnegative(),
  suffix: z.string().trim().max(12).default(''),
});

export const profileWorkspaceStrengthSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(80),
  description: z.string().trim().min(6, 'Description must be at least 6 characters').max(240),
  icon: z.enum(ABOUT_STRENGTH_ICON_KEYS).default('code'),
});

export const profileWorkspacePeriodSchema = z.object({
  company: z.string().trim().min(1, 'Company is required').max(100),
  role: z.string().trim().min(1, 'Role is required').max(120),
  start: isoOrDateInputSchema,
  end: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine((v) => v === null || !Number.isNaN(Date.parse(v)), {
      message: 'End date must be blank (present) or a valid date',
    }),
  relevant: z.boolean().default(true),
});

export const profileWorkspaceSchema = z.object({
  // Hero & Identity
  fullName: z.string().trim().min(2, 'Full name is required').max(80),
  headline: z.string().trim().min(2, 'Headline is required').max(120),
  roles: z.array(z.string().trim().min(1).max(60)).min(1, 'Add at least one role').max(16),
  typewriterLines: z
    .array(z.string().trim().min(4).max(200))
    .min(1, 'Add at least one typewriter line')
    .max(10),
  profileImageUrl: optionalUrlOrPathSchema.refine((v) => v.length > 0, 'Profile image URL is required'),
  profileImageAlt: z.string().trim().min(2, 'Image alt text is required').max(180),
  availabilityStatus: z.enum(['open', 'busy']).default('open'),
  availabilityLabel: z.string().trim().min(2).max(80),
  ctaPrimaryLabel: z.string().trim().min(1).max(60),
  ctaPrimaryHref: optionalUrlOrPathSchema.refine((v) => v.length > 0, 'Primary CTA href is required'),
  ctaSecondaryLabel: z.string().trim().min(1).max(60),
  ctaSecondaryHref: optionalUrlOrPathSchema.refine((v) => v.length > 0, 'Secondary CTA href is required'),

  // Resume Upload
  resumeEnabled: z.boolean().default(true),
  resumeUrl: optionalUrlOrPathSchema.default(''),

  // Socials & Hero Orbit Tech
  socials: z.array(profileWorkspaceSocialSchema).max(10).default([]),
  orbitTech: z.array(profileWorkspaceOrbitSchema).max(16).default([]),

  // About Section
  aboutSummary: z.string().trim().min(20, 'About summary must be at least 20 characters').max(4000),
  aboutLocation: z.string().trim().min(2, 'Location is required').max(120),
  aboutLanguages: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  aboutCurrentFocus: z.array(z.string().trim().min(2).max(100)).max(12).default([]),
  aboutFunFacts: z.array(z.string().trim().min(4).max(200)).max(10).default([]),
  aboutImageUrl: optionalUrlOrPathSchema.optional().default(''),
  aboutImageAlt: z.string().trim().max(180).optional().default(''),
  aboutHighlights: z.array(profileWorkspaceHighlightSchema).min(1).max(8),
  aboutStrengths: z.array(profileWorkspaceStrengthSchema).min(1).max(8),

  // Career Clock
  careerStartDate: isoOrDateInputSchema,
  careerPeriods: z.array(profileWorkspacePeriodSchema).min(1, 'Add at least one career period').max(30),
  careerSectionTitle: z.string().trim().min(2).max(80).default('Experience in motion'),
  careerSectionSubtitle: z
    .string()
    .trim()
    .max(220)
    .default('Real-time tenure calculated from verified employment intervals, counting overlaps once.'),
  careerTotalTitle: z.string().trim().min(2).max(80).default('Total Experience'),
  careerRelevantTitle: z.string().trim().min(2).max(80).default('Relevant Experience'),

  // Home Section Order & Visibility
  sectionOrder: z
    .array(portfolioSectionKeySchema)
    .min(1)
    .default([...DEFAULT_SECTION_ORDER]),
  sectionVisibility: z
    .record(z.string(), z.boolean())
    .default({ ...DEFAULT_SECTION_VISIBILITY }),
});

export type ProfileWorkspaceInput = z.infer<typeof profileWorkspaceSchema>;

/**
 * Normalizes a persisted or draft ProfileWorkspace object into the 4 public portfolio domain models.
 */
export function mapWorkspaceToPublicModels(workspace: ProfileWorkspaceInput): {
  profile: ProfileData;
  about: AboutData;
  careerClock: CareerClockData;
  sectionOrder: PortfolioSectionKey[];
  sectionVisibility: Record<PortfolioSectionKey, boolean>;
} {
  const normalizedOrder = Array.from(
    new Set<PortfolioSectionKey>([...workspace.sectionOrder, ...DEFAULT_SECTION_ORDER]),
  );

  const normalizedVisibility = { ...DEFAULT_SECTION_VISIBILITY };
  for (const key of PORTFOLIO_SECTION_KEYS) {
    if (typeof workspace.sectionVisibility[key] === 'boolean') {
      normalizedVisibility[key] = workspace.sectionVisibility[key];
    }
  }

  return {
    profile: {
      fullName: workspace.fullName,
      headline: workspace.headline,
      roles: workspace.roles,
      typewriterLines: workspace.typewriterLines,
      profileImage: {
        url: workspace.profileImageUrl,
        publicId: '',
        alt: workspace.profileImageAlt,
      },
      resume: {
        url: workspace.resumeUrl,
        publicId: '',
        enabled: workspace.resumeEnabled,
      },
      socials: workspace.socials,
      orbitTech: workspace.orbitTech,
      availability: {
        status: workspace.availabilityStatus,
        label: workspace.availabilityLabel,
      },
      ctaPrimary: {
        label: workspace.ctaPrimaryLabel,
        href: workspace.ctaPrimaryHref,
      },
      ctaSecondary: {
        label: workspace.ctaSecondaryLabel,
        href: workspace.ctaSecondaryHref,
      },
    },
    about: {
      summary: workspace.aboutSummary,
      highlights: workspace.aboutHighlights,
      strengths: workspace.aboutStrengths,
      currentFocus: workspace.aboutCurrentFocus,
      location: workspace.aboutLocation,
      languages: workspace.aboutLanguages,
      image: workspace.aboutImageUrl
        ? {
            url: workspace.aboutImageUrl,
            publicId: '',
            alt: workspace.aboutImageAlt || workspace.fullName,
          }
        : undefined,
      funFacts: workspace.aboutFunFacts,
    },
    careerClock: {
      careerStartDate: workspace.careerStartDate,
      periods: workspace.careerPeriods.map((p) => ({
        company: p.company,
        role: p.role,
        start: p.start,
        end: p.end ?? null,
        relevant: p.relevant,
      })),
      customLabels: {
        sectionEyebrow: 'LIVE TENURE',
        sectionTitle: workspace.careerSectionTitle,
        sectionSubtitle: workspace.careerSectionSubtitle,
        totalTitle: workspace.careerTotalTitle,
        relevantTitle: workspace.careerRelevantTitle,
        cardEyebrow: 'LIVE TENURE',
      },
    },
    sectionOrder: normalizedOrder,
    sectionVisibility: normalizedVisibility,
  };
}
