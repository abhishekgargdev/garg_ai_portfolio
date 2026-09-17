import type { z } from 'zod';
import type {
  journeyImageSchema,
  journeyItemSchema,
  journeyListQuerySchema,
  journeyMilestoneTypeSchema,
} from '@/lib/validators/journey';

export type JourneyMilestoneTypeValue = z.infer<typeof journeyMilestoneTypeSchema>;
export type JourneyImage = z.infer<typeof journeyImageSchema>;
export type JourneyItemData = z.infer<typeof journeyItemSchema>;
export type JourneyListQuery = z.infer<typeof journeyListQuerySchema>;
