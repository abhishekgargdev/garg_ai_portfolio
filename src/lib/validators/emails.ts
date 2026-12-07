import { z } from 'zod';

export const EMAIL_TEMPLATE_CATEGORIES = [
  'contact',
  'security',
  'automation',
  'custom',
] as const;

export type EmailTemplateCategory = (typeof EMAIL_TEMPLATE_CATEGORIES)[number];

export const emailTemplateKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/,
    'Template key must be 3–64 lowercase letters, numbers, or hyphens',
  );

export const emailTemplateCreateSchema = z.object({
  key: emailTemplateKeySchema,
  label: z.string().trim().min(2, 'Label is required').max(100),
  description: z.string().trim().max(400).default(''),
  category: z.enum(EMAIL_TEMPLATE_CATEGORIES).default('custom'),
  subjectTemplate: z.string().trim().min(1, 'Subject template is required').max(300),
  htmlTemplate: z.string().trim().min(10, 'HTML template is required').max(60_000),
  textTemplate: z.string().trim().max(30_000).default(''),
  sampleDataJson: z.string().trim().max(20_000).default('{}'),
});

export const emailTemplateUpdateSchema = emailTemplateCreateSchema
  .omit({ key: true })
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one template field to update',
  });

export const emailTemplatePreviewSchema = z.object({
  subjectTemplate: z.string().max(300).default('Preview Email'),
  htmlTemplate: z.string().max(60_000),
  textTemplate: z.string().max(30_000).default(''),
  sampleDataJson: z.string().max(20_000).default('{}'),
});

export type EmailTemplateCreateInput = z.infer<typeof emailTemplateCreateSchema>;
export type EmailTemplateUpdateInput = z.infer<typeof emailTemplateUpdateSchema>;
export type EmailTemplatePreviewInput = z.infer<typeof emailTemplatePreviewSchema>;
