import { SKILL_LEVEL_LABELS, SKILL_LEVEL_MAX, SKILL_LEVEL_MIN } from '@/constants/skills';
import type {
  FlattenedSkillMatch,
  SkillCategoryData,
  SkillsListQuery,
} from '@/types/skills';

/**
 * Sorts skill categories deterministically by explicit `order` ascending, then name.
 */
export function sortSkillCategories(categories: SkillCategoryData[]): SkillCategoryData[] {
  return [...categories].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Filters categories for server-side query parameters (`category`, `featured`, `q`).
 */
export function filterSkillCategories(
  categories: SkillCategoryData[],
  query: SkillsListQuery,
): SkillCategoryData[] {
  const normalizedCategory = query.category?.trim().toLowerCase();
  const normalizedQuery = query.q?.trim().toLowerCase();

  return sortSkillCategories(categories).reduce<SkillCategoryData[]>((acc, category) => {
    if (
      normalizedCategory &&
      category.id.toLowerCase() !== normalizedCategory &&
      category.name.toLowerCase() !== normalizedCategory
    ) {
      return acc;
    }

    const filteredSkills = category.skills.filter((skill) => {
      if (query.featured !== undefined && skill.featured !== query.featured) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        skill.name.toLowerCase().includes(normalizedQuery) ||
        skill.iconKey.toLowerCase().includes(normalizedQuery) ||
        category.name.toLowerCase().includes(normalizedQuery)
      );
    });

    if (filteredSkills.length > 0) {
      acc.push({
        ...category,
        skills: filteredSkills,
      });
    }

    return acc;
  }, []);
}

/**
 * Flattens matching skills across all categories for the cross-category search bar.
 * Preserves category order and annotates each result with its parent category label.
 */
export function searchSkillsAcrossCategories(
  categories: SkillCategoryData[],
  rawQuery: string,
): FlattenedSkillMatch[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const matches: FlattenedSkillMatch[] = [];

  for (const category of sortSkillCategories(categories)) {
    const categoryMatches = category.name.toLowerCase().includes(query);

    for (const skill of category.skills) {
      const skillMatches =
        skill.name.toLowerCase().includes(query) ||
        skill.iconKey.toLowerCase().includes(query);

      if (categoryMatches || skillMatches) {
        matches.push({
          skill,
          categoryId: category.id,
          categoryName: category.name,
          categoryIcon: category.icon,
        });
      }
    }
  }

  return matches;
}

/**
 * Converts a 1-5 proficiency level into a clamped percentage (20% to 100%).
 */
export function getProficiencyPercent(level: number): number {
  const clamped = Math.min(SKILL_LEVEL_MAX, Math.max(SKILL_LEVEL_MIN, Math.round(level)));
  return Math.round((clamped / SKILL_LEVEL_MAX) * 100);
}

/**
 * Returns the human-readable proficiency label for levels 1-5.
 */
export function getProficiencyLabel(level: number): string {
  const clamped = Math.min(SKILL_LEVEL_MAX, Math.max(SKILL_LEVEL_MIN, Math.round(level)));
  return SKILL_LEVEL_LABELS[clamped] ?? 'Proficient';
}

/**
 * Formats numeric `yearsUsed` concisely for hover reveals and screen readers.
 */
export function formatYearsUsed(yearsUsed: number): string {
  if (yearsUsed <= 0) return '< 1 yr';
  if (yearsUsed === 1) return '1 yr';
  const formatted = Number.isInteger(yearsUsed) ? String(yearsUsed) : yearsUsed.toFixed(1);
  return `${formatted} yrs`;
}

/**
 * Counts total skills across all categories.
 */
export function getTotalSkillCount(categories: SkillCategoryData[]): number {
  return categories.reduce((sum, category) => sum + category.skills.length, 0);
}
