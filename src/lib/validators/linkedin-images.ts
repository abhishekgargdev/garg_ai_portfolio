import { z } from 'zod';
import {
  DEFAULT_IMAGE_STYLE_PROFILE,
  IMAGE_ASPECT_RATIOS,
  IMAGE_PROMPT_TOOLS,
  LINKEDIN_IMAGE_STATUSES,
  LINKEDIN_IMAGE_UPLOAD_LIMITS,
} from '@/constants/linkedin-images';

export const linkedinImagePromptSchema = z.object({
  label: z.string().trim().min(2).max(100),
  tool: z.enum(IMAGE_PROMPT_TOOLS).default('general'),
  aspectRatio: z.enum(IMAGE_ASPECT_RATIOS).default('1:1'),
  prompt: z.string().trim().min(10).max(2000),
  negativePrompt: z.string().trim().max(800).default(''),
  overlayText: z.string().trim().max(80).default(''),
  altText: z.string().trim().max(LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS).default(''),
  whyItFits: z.string().trim().max(300).default(''),
  createdAt: z.string().optional(),
});

export const linkedinImageAssetSchema = z.object({
  url: z.string().url(),
  publicId: z.string().trim().min(1).max(300),
  width: z.number().int().min(1).max(12000),
  height: z.number().int().min(1).max(12000),
  format: z.string().trim().min(1).max(20),
  bytes: z.number().int().min(1),
});

export const linkedinPostImageConfigSchema = z.object({
  required: z.boolean().default(false),
  status: z.enum(LINKEDIN_IMAGE_STATUSES).default('none'),
  prompts: z.array(linkedinImagePromptSchema).max(12).default([]),
  selectedPromptIndex: z.number().int().min(0).max(11).default(0),
  asset: linkedinImageAssetSchema.nullable().default(null),
  altText: z.string().trim().max(LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS).default(''),
  linkedinImageUrn: z.string().trim().max(240).nullable().default(null),
  uploadError: z.string().trim().max(500).nullable().default(null),
});

export const generateImagePromptsRequestSchema = z.object({
  instruction: z.string().trim().max(400).optional().default(''),
  aspectRatio: z.enum(IMAGE_ASPECT_RATIOS).optional(),
  tool: z.enum(IMAGE_PROMPT_TOOLS).optional().default('general'),
});

export const patchPostImageSchema = z
  .object({
    required: z.boolean().optional(),
    selectedPromptIndex: z.number().int().min(0).max(11).optional(),
    altText: z
      .string()
      .trim()
      .max(LINKEDIN_IMAGE_UPLOAD_LIMITS.ALT_TEXT_MAX_CHARS)
      .optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one image field to update',
  });

export const imageWorklistQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).optional().default(14),
  status: z.enum([...LINKEDIN_IMAGE_STATUSES, 'all', 'needs_attention']).optional().default('all'),
});

export const imageStyleProfileSchema = z.object({
  brandDescription: z
    .string()
    .trim()
    .min(10)
    .max(1200)
    .default(DEFAULT_IMAGE_STYLE_PROFILE.brandDescription),
  defaultAspectRatio: z
    .enum(IMAGE_ASPECT_RATIOS)
    .default(DEFAULT_IMAGE_STYLE_PROFILE.defaultAspectRatio),
  preferredStyles: z
    .array(z.string().trim().min(2).max(140))
    .max(10)
    .default([...DEFAULT_IMAGE_STYLE_PROFILE.preferredStyles]),
  forbiddenElements: z
    .array(z.string().trim().min(2).max(160))
    .max(20)
    .default([...DEFAULT_IMAGE_STYLE_PROFILE.forbiddenElements]),
  colorPalette: z
    .array(z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Use #RRGGBB hex colors'))
    .min(1)
    .max(10)
    .default([...DEFAULT_IMAGE_STYLE_PROFILE.colorPalette]),
});

export const imageStyleProfileUpdateSchema = imageStyleProfileSchema.partial();
