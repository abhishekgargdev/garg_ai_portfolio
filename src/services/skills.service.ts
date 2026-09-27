import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { filterSkillCategories, sortSkillCategories } from '@/lib/skills';
import { skillCategorySchema } from '@/lib/validators/skills';
import { DEFAULT_SKILL_CATEGORIES } from '@/models/skill-category.model';
import { skillsRepository } from '@/repositories/skills.repository';
import type { SkillCategoryData, SkillsListQuery } from '@/types/skills';

export const skillsService = {
  /**
   * Returns published SkillCategory records ordered by `order` ascending, cached in Redis (60s TTL).
   * Falls back to validated sample JSON when MongoDB is not configured or has no published records yet.
   */
  async getPublicSkills(
    query: SkillsListQuery = {},
  ): Promise<{ categories: SkillCategoryData[]; cached: boolean }> {
    const result = await getOrSet<SkillCategoryData[]>(
      CACHE_KEYS.publicSkills(query.category, query.q, query.featured),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) {
          return filterSkillCategories(DEFAULT_SKILL_CATEGORIES, query);
        }

        try {
          const docs = await skillsRepository.listPublished();
          if (docs.length === 0) {
            return filterSkillCategories(DEFAULT_SKILL_CATEGORIES, query);
          }

          const validated = docs.reduce<SkillCategoryData[]>((acc, item) => {
            const parsed = skillCategorySchema.safeParse(item);
            if (parsed.success) acc.push(parsed.data);
            return acc;
          }, []);

          return filterSkillCategories(sortSkillCategories(validated), query);
        } catch (err) {
          logger.warn('Falling back to sample Skills data because MongoDB query failed', {
            error: err,
          });
          return filterSkillCategories(DEFAULT_SKILL_CATEGORIES, query);
        }
      },
      [CACHE_KEYS.publicSectionPrefix('skills')],
    );

    return { categories: result.value, cached: result.cached };
  },
};
