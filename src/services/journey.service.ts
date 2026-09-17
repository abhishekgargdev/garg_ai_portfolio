import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { sortJourneyItems } from '@/lib/journey-beyond';
import { logger } from '@/lib/logger';
import { journeyItemSchema } from '@/lib/validators/journey';
import { DEFAULT_JOURNEY_ITEMS } from '@/models/journey.model';
import { journeyRepository } from '@/repositories/journey.repository';
import type { JourneyItemData, JourneyListQuery } from '@/types/journey';

function filterDefaultJourney(query: JourneyListQuery): JourneyItemData[] {
  const base = query.milestoneType
    ? DEFAULT_JOURNEY_ITEMS.filter((item) => item.milestoneType === query.milestoneType)
    : DEFAULT_JOURNEY_ITEMS;
  return sortJourneyItems(base);
}

export const journeyService = {
  /**
   * Returns published Journey milestones ordered by `order` ascending, cached in Redis (60s TTL).
   * Falls back to validated sample JSON when MongoDB is not configured or has no published records yet.
   */
  async getPublicJourney(
    query: JourneyListQuery = {},
  ): Promise<{ items: JourneyItemData[]; cached: boolean }> {
    const result = await getOrSet<JourneyItemData[]>(
      CACHE_KEYS.publicJourney(query.milestoneType),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) {
          return filterDefaultJourney(query);
        }

        try {
          const docs = await journeyRepository.listPublished(query.milestoneType);
          if (docs.length === 0) {
            return filterDefaultJourney(query);
          }

          const validated = docs.reduce<JourneyItemData[]>((acc, item) => {
            const parsed = journeyItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);

          return sortJourneyItems(validated);
        } catch (err) {
          logger.warn('Falling back to sample Journey data because MongoDB query failed', {
            error: err,
          });
          return filterDefaultJourney(query);
        }
      },
      [CACHE_KEYS.publicSectionPrefix('journey')],
    );

    return { items: result.value, cached: result.cached };
  },
};
