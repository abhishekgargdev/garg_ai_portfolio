import { z } from 'zod';

export const contentStatusSchema = z.enum(['draft', 'published']);

export const baseSectionFieldsSchema = z.object({
  status: contentStatusSchema.default('draft'),
  visible: z.boolean().default(true),
  order: z.number().int().min(0).default(0),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(120).optional().default(''),
  status: z.enum(['all', 'draft', 'published']).optional().default('all'),
});

export const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1).max(500),
});

export const publishActionSchema = z.object({
  action: z.enum(['publish', 'unpublish', 'toggle-visibility', 'revert']),
  version: z.number().int().positive().optional(),
  visible: z.boolean().optional(),
});

export const importPayloadSchema = z.object({
  items: z.array(z.record(z.string(), z.unknown())).min(1).max(200),
  commit: z.boolean().default(false),
  mode: z.enum(['merge', 'replace']).default('merge'),
});

export const aiSuggestRequestSchema = z.object({
  mode: z.enum(['generate', 'improve', 'job-target']).default('generate'),
  rawText: z.string().max(15000).optional().default(''),
  targetRole: z.string().max(200).optional(),
  currentDraft: z.record(z.string(), z.unknown()).optional(),
  tweak: z.string().max(500).optional(),
});

export const previewTokenRequestSchema = z.object({
  section: z.string().trim().min(1).max(60),
  draft: z.record(z.string(), z.unknown()),
});

export const bulkActionSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum(['publish', 'draft', 'show', 'hide', 'delete']),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type ReorderInput = z.infer<typeof reorderSchema>;
export type PublishActionInput = z.infer<typeof publishActionSchema>;
export type ImportPayloadInput = z.infer<typeof importPayloadSchema>;
export type AiSuggestRequestInput = z.infer<typeof aiSuggestRequestSchema>;
export type PreviewTokenRequestInput = z.infer<typeof previewTokenRequestSchema>;
export type BulkActionInput = z.infer<typeof bulkActionSchema>;
