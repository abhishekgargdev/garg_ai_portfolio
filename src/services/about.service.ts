import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { aboutSchema, careerClockSchema } from '@/lib/validators/about';
import { DEFAULT_ABOUT_DATA, DEFAULT_CAREER_CLOCK_DATA } from '@/models';
import { aboutRepository } from '@/repositories/about.repository';
import type { AboutData, CareerClockData } from '@/types/about';

function toAboutDto(raw: Partial<AboutData> | null | undefined): AboutData {
  const merged = {
    ...DEFAULT_ABOUT_DATA,
    ...(raw ?? {}),
  };
  const parsed = aboutSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_ABOUT_DATA;
}

function toCareerClockDto(raw: Partial<CareerClockData> | null | undefined): CareerClockData {
  const merged = {
    ...DEFAULT_CAREER_CLOCK_DATA,
    ...(raw ?? {}),
    customLabels: {
      ...DEFAULT_CAREER_CLOCK_DATA.customLabels,
      ...(raw?.customLabels ?? {}),
    },
  };
  const parsed = careerClockSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_CAREER_CLOCK_DATA;
}

export const aboutService = {
  /**
   * Returns the single-document About payload, cached in Redis (60s TTL).
   */
  async getPublicAbout(): Promise<{ about: AboutData; cached: boolean }> {
    const result = await getOrSet<AboutData>(
      CACHE_KEYS.publicAbout(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) return DEFAULT_ABOUT_DATA;
        try {
          const doc = await aboutRepository.getOrCreateAbout();
          return toAboutDto(doc);
        } catch (err) {
          logger.warn('Falling back to sample About data because MongoDB query failed', {
            error: err,
          });
          return DEFAULT_ABOUT_DATA;
        }
      },
      [CACHE_KEYS.publicAbout()],
    );

    return { about: result.value, cached: result.cached };
  },

  /**
   * Returns the single-document CareerClock payload, cached in Redis (60s TTL).
   */
  async getPublicCareerClock(): Promise<{ careerClock: CareerClockData; cached: boolean }> {
    const result = await getOrSet<CareerClockData>(
      CACHE_KEYS.publicCareerClock(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) return DEFAULT_CAREER_CLOCK_DATA;
        try {
          const doc = await aboutRepository.getOrCreateCareerClock();
          return toCareerClockDto(doc);
        } catch (err) {
          logger.warn('Falling back to sample CareerClock data because MongoDB query failed', {
            error: err,
          });
          return DEFAULT_CAREER_CLOCK_DATA;
        }
      },
      [CACHE_KEYS.publicCareerClock()],
    );

    return { careerClock: result.value, cached: result.cached };
  },
};
