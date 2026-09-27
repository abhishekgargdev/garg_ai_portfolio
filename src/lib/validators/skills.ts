import { z } from 'zod';
import { SKILL_LEVEL_MAX, SKILL_LEVEL_MIN } from '@/constants/skills';

export const skillItemSchema = z.object({
  name: z.string().trim().min(1, 'Skill name is required').max(64),
  iconKey: z.string().trim().min(1, 'Icon key is required').max(64),
  level: z
    .number()
    .int('Proficiency level must be a whole number')
    .min(SKILL_LEVEL_MIN, `Level must be at least ${SKILL_LEVEL_MIN}`)
    .max(SKILL_LEVEL_MAX, `Level must be at most ${SKILL_LEVEL_MAX}`),
  yearsUsed: z
    .number()
    .min(0, 'Years used cannot be negative')
    .max(30, 'Years used must be 30 or less'),
  featured: z.boolean().default(false),
});

export const skillCategoryInputSchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(80),
  icon: z.string().trim().min(1, 'Category icon is required').max(40).default('code'),
  order: z.number().int().min(0).max(500).default(0),
  skills: z
    .array(skillItemSchema)
    .min(1, 'At least one skill is required per category')
    .max(50),
});

export const skillCategorySchema = skillCategoryInputSchema.extend({
  id: z.string().trim().min(1).max(80),
});

export const skillsListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
