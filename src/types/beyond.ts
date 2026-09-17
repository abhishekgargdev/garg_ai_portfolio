import type { z } from 'zod';
import type {
  beyondCategorySchema,
  beyondImageSchema,
  beyondItemSchema,
  beyondListQuerySchema,
} from '@/lib/validators/beyond';

export type BeyondCategoryValue = z.infer<typeof beyondCategorySchema>;
export type BeyondImage = z.infer<typeof beyondImageSchema>;
export type BeyondItemData = z.infer<typeof beyondItemSchema>;
export type BeyondListQuery = z.infer<typeof beyondListQuerySchema>;
