import type { z } from 'zod';
import type {
  skillCategoryInputSchema,
  skillCategorySchema,
  skillItemSchema,
  skillsListQuerySchema,
} from '@/lib/validators/skills';

export type SkillItemData = z.infer<typeof skillItemSchema>;
export type SkillCategoryInput = z.infer<typeof skillCategoryInputSchema>;
export type SkillCategoryData = z.infer<typeof skillCategorySchema>;
export type SkillsListQuery = z.infer<typeof skillsListQuerySchema>;

export interface FlattenedSkillMatch {
  skill: SkillItemData;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
}
