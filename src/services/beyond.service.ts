import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { filterBeyondItems } from '@/lib/journey-beyond';
import { logger } from '@/lib/logger';
import { beyondItemSchema } from '@/lib/validators/beyond';
import { DEFAULT_BEYOND_ITEMS } from '@/models/beyond.model';
import { beyondRepository } from '@/repositories/beyond.repository';
import type { BeyondItemData, BeyondListQuery } from '@/types/beyond';

function filterDefaultBeyond(query: BeyondListQuery): BeyondItemData[] {
  const byCategory = filterBeyondItems(DEFAULT_BEYOND_ITEMS, query.category ?? 'all');
  if (typeof query.featured === 'boolean') {
    return byCategory.filter((item) => item.featured === query.featured);
  }
  return byCategory;
}

export const beyondService = {
  /**
   * Returns published Beyond the Code items sorted with featured items first,
   * cached in Redis (60s TTL). Falls back to sample JSON when MongoDB is unset or empty.
   */
  async getPublicBeyond(
    query: BeyondListQuery = {},
  ): Promise<{ items: BeyondItemData[]; cached: boolean }> {
    const result = await getOrSet<BeyondItemData[]>(
      CACHE_KEYS.publicBeyond(query.category, query.featured),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) {
          return filterDefaultBeyond(query);
        }

        try {
          const docs = await beyondRepository.listPublished(query);
          if (docs.length === 0) {
            return filterDefaultBeyond(query);
          }

          const validated = docs.reduce<BeyondItemData[]>((acc, item) => {
            const parsed = beyondItemSchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);

          return filterBeyondItems(validated, query.category ?? 'all');
        } catch (err) {
          logger.warn('Falling back to sample Beyond data because MongoDB query failed', {
            error: err,
          });
          return filterDefaultBeyond(query);
        }
      },
      [CACHE_KEYS.publicSectionPrefix('beyond-the-code')],
    );

    return { items: result.value, cached: result.cached };
  },
};
