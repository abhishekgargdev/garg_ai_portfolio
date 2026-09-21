import type { z } from 'zod';
import type {
  achievementItemSchema,
  achievementMetricSchema,
  achievementQuerySchema,
  certificationItemSchema,
  certificationQuerySchema,
  educationItemSchema,
  experienceItemSchema,
  experiencePromotionSchema,
  experienceTechnologySchema,
  testimonialItemSchema,
  testimonialQuerySchema,
} from '@/lib/validators/credentials';

export type ExperiencePromotion = z.infer<typeof experiencePromotionSchema>;
export type ExperienceTechnology = z.infer<typeof experienceTechnologySchema>;
export type ExperienceItemData = z.infer<typeof experienceItemSchema>;
export type EducationItemData = z.infer<typeof educationItemSchema>;
export type CertificationItemData = z.infer<typeof certificationItemSchema>;
export type CertificationQuery = z.infer<typeof certificationQuerySchema>;
export type AchievementMetric = z.infer<typeof achievementMetricSchema>;
export type AchievementItemData = z.infer<typeof achievementItemSchema>;
export type AchievementQuery = z.infer<typeof achievementQuerySchema>;
export type TestimonialItemData = z.infer<typeof testimonialItemSchema>;
export type TestimonialQuery = z.infer<typeof testimonialQuerySchema>;
