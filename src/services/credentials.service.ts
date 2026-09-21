import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { getOrSet } from '@/lib/cache';
import {
  filterAndSortCertifications,
  sortExperienceItems,
  sortTestimonials,
} from '@/lib/credentials';
import { isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import {
  achievementItemSchema,
  certificationItemSchema,
  educationItemSchema,
  experienceItemSchema,
  testimonialItemSchema,
} from '@/lib/validators/credentials';
import {
  DEFAULT_ACHIEVEMENT_ITEMS,
  DEFAULT_CERTIFICATION_ITEMS,
  DEFAULT_EDUCATION_ITEMS,
  DEFAULT_EXPERIENCE_ITEMS,
  DEFAULT_TESTIMONIAL_ITEMS,
} from '@/models';
import { credentialsRepository } from '@/repositories/credentials.repository';
import type {
  AchievementItemData,
  AchievementQuery,
  CertificationItemData,
  CertificationQuery,
  EducationItemData,
  ExperienceItemData,
  TestimonialItemData,
  TestimonialQuery,
} from '@/types/credentials';

export const credentialsService = {
  async getPublicExperience(): Promise<{ items: ExperienceItemData[]; cached: boolean }> {
    const result = await getOrSet<ExperienceItemData[]>(
      CACHE_KEYS.publicExperience(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) {
          return sortExperienceItems(DEFAULT_EXPERIENCE_ITEMS);
        }
        try {
          const docs = await credentialsRepository.listPublishedExperience();
          if (docs.length === 0) return sortExperienceItems(DEFAULT_EXPERIENCE_ITEMS);
          const validated = docs.reduce<ExperienceItemData[]>((acc, item) => {
            const parsed = experienceItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);
          return sortExperienceItems(validated);
        } catch (err) {
          logger.warn('Falling back to sample Experience data', { error: err });
          return sortExperienceItems(DEFAULT_EXPERIENCE_ITEMS);
        }
      },
      [CACHE_KEYS.publicSectionPrefix('experience')],
    );

    return { items: result.value, cached: result.cached };
  },

  async getPublicEducation(): Promise<{ items: EducationItemData[]; cached: boolean }> {
    const result = await getOrSet<EducationItemData[]>(
      CACHE_KEYS.publicEducation(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) return DEFAULT_EDUCATION_ITEMS;
        try {
          const docs = await credentialsRepository.listPublishedEducation();
          if (docs.length === 0) return DEFAULT_EDUCATION_ITEMS;
          return docs.reduce<EducationItemData[]>((acc, item) => {
            const parsed = educationItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);
        } catch (err) {
          logger.warn('Falling back to sample Education data', { error: err });
          return DEFAULT_EDUCATION_ITEMS;
        }
      },
      [CACHE_KEYS.publicSectionPrefix('education')],
    );

    return { items: result.value, cached: result.cached };
  },

  async getPublicCertifications(
    query: Partial<CertificationQuery> = {},
  ): Promise<{ items: CertificationItemData[]; cached: boolean }> {
    const sortBy = query.sort ?? 'newest';
    const result = await getOrSet<CertificationItemData[]>(
      CACHE_KEYS.publicCertifications(query.issuer, sortBy),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) {
          return filterAndSortCertifications(
            DEFAULT_CERTIFICATION_ITEMS,
            query.issuer ?? 'all',
            sortBy,
          );
        }
        try {
          const docs = await credentialsRepository.listPublishedCertifications(query);
          if (docs.length === 0) {
            return filterAndSortCertifications(
              DEFAULT_CERTIFICATION_ITEMS,
              query.issuer ?? 'all',
              sortBy,
            );
          }
          const validated = docs.reduce<CertificationItemData[]>((acc, item) => {
            const parsed = certificationItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);
          return filterAndSortCertifications(validated, query.issuer ?? 'all', sortBy);
        } catch (err) {
          logger.warn('Falling back to sample Certifications data', { error: err });
          return filterAndSortCertifications(
            DEFAULT_CERTIFICATION_ITEMS,
            query.issuer ?? 'all',
            sortBy,
          );
        }
      },
      [CACHE_KEYS.publicSectionPrefix('certifications')],
    );

    return { items: result.value, cached: result.cached };
  },

  async getPublicAchievements(
    query: AchievementQuery = {},
  ): Promise<{ items: AchievementItemData[]; cached: boolean }> {
    const result = await getOrSet<AchievementItemData[]>(
      CACHE_KEYS.publicAchievements(query.category),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const fallback = query.category
          ? DEFAULT_ACHIEVEMENT_ITEMS.filter((item) => item.category === query.category)
          : DEFAULT_ACHIEVEMENT_ITEMS;

        if (!isDatabaseConfigured()) return fallback;
        try {
          const docs = await credentialsRepository.listPublishedAchievements(query);
          if (docs.length === 0) return fallback;
          return docs.reduce<AchievementItemData[]>((acc, item) => {
            const parsed = achievementItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);
        } catch (err) {
          logger.warn('Falling back to sample Achievements data', { error: err });
          return fallback;
        }
      },
      [CACHE_KEYS.publicSectionPrefix('achievements')],
    );

    return { items: result.value, cached: result.cached };
  },

  async getPublicTestimonials(
    query: TestimonialQuery = {},
  ): Promise<{ items: TestimonialItemData[]; cached: boolean }> {
    const result = await getOrSet<TestimonialItemData[]>(
      CACHE_KEYS.publicTestimonials(query.featured),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const fallback =
          typeof query.featured === 'boolean'
            ? sortTestimonials(DEFAULT_TESTIMONIAL_ITEMS).filter(
                (item) => item.featured === query.featured,
              )
            : sortTestimonials(DEFAULT_TESTIMONIAL_ITEMS);

        if (!isDatabaseConfigured()) return fallback;
        try {
          const docs = await credentialsRepository.listPublishedTestimonials(query);
          if (docs.length === 0) return fallback;
          const validated = docs.reduce<TestimonialItemData[]>((acc, item) => {
            const parsed = testimonialItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);
          return sortTestimonials(validated);
        } catch (err) {
          logger.warn('Falling back to sample Testimonials data', { error: err });
          return fallback;
        }
      },
      [CACHE_KEYS.publicSectionPrefix('testimonials')],
    );

    return { items: result.value, cached: result.cached };
  },
};
