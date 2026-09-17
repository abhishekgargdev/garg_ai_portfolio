import { z } from 'zod';
import { BEYOND_CATEGORIES } from '@/constants/beyond';

const safeImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => value.startsWith('/') || value.startsWith('https://'),
    'Image URL must be a relative path or HTTPS URL',
  );

const safeExternalLinkSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'External link must be a valid HTTP(S) URL');

export const beyondCategorySchema = z.enum(BEYOND_CATEGORIES);

export const beyondImageSchema = z.object({
  url: safeImageUrlSchema,
  publicId: z.string().trim().max(240).optional().default(''),
  alt: z.string().trim().min(1).max(200),
  caption: z.string().trim().max(240).optional().default(''),
  aspectRatio: z.enum(['portrait', 'landscape', 'square', 'wide']).optional().default('landscape'),
});

export const beyondItemSchema = z.object({
  id: z.string().trim().min(1).max(120),
  category: beyondCategorySchema,
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(6).max(600),
  images: z.array(beyondImageSchema).min(1).max(12),
  link: safeExternalLinkSchema.optional().default(''),
  featured: z.boolean().default(false),
  order: z.number().int().min(0).max(10000).default(0),
});

export const beyondListQuerySchema = z.object({
  category: beyondCategorySchema.optional(),
  featured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});
