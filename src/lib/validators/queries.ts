import { z } from 'zod';
import {
  AI_REPLY_TONES,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  CONTACT_QUERY_STATUSES,
  CONTACT_SUBJECTS,
  MAX_ATTACHMENTS_PER_REPLY,
  MAX_DIRECT_ATTACHMENT_BYTES,
  MAX_RECIPIENTS_PER_FIELD,
  QUERY_BULK_ACTIONS,
  QUERY_FILTER_BUCKETS,
} from '@/constants/contact';

const safeEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(160)
  .refine((val) => !/[\r\n]/.test(val), 'Invalid email header characters');

const safeExternalUrlSchema = z
  .string()
  .trim()
  .url('Attachment URL must be a valid URL')
  .max(1000)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host.endsWith('.local') ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }, 'Attachment links must use a public HTTPS URL');

export const queryAttachmentInputSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(1, 'Filename is required')
      .max(160)
      .transform((name) => name.replace(/[\\/:"*?<>|\r\n]+/g, '_')),
    mimeType: z
      .string()
      .trim()
      .refine(
        (mime) =>
          (ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(mime),
        'Unsupported attachment file type',
      ),
    sizeBytes: z
      .number()
      .int()
      .min(1)
      .max(MAX_DIRECT_ATTACHMENT_BYTES, 'Attachment exceeds 5 MB limit'),
    mode: z.enum(['cloudinary', 'direct']),
    url: safeExternalUrlSchema.optional(),
    contentBase64: z.string().trim().max(7_200_000).optional(),
  })
  .superRefine((att, ctx) => {
    if (att.mode === 'cloudinary' && !att.url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['url'],
        message: 'Cloudinary attachment requires a valid HTTPS URL',
      });
    }
    if (att.mode === 'direct') {
      if (!att.contentBase64) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contentBase64'],
          message: 'Direct attachment requires base64 file content',
        });
        return;
      }
      const cleanBase64 = att.contentBase64.replace(/^data:[^;]+;base64,/, '');
      const decodedBytes = Math.floor((cleanBase64.length * 3) / 4);
      if (decodedBytes > MAX_DIRECT_ATTACHMENT_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['contentBase64'],
          message: 'Direct file attachment exceeds the 5 MB maximum size',
        });
      }
    }
  });

export const queriesListQuerySchema = z.object({
  bucket: z.enum(QUERY_FILTER_BUCKETS).default('all'),
  status: z.enum(CONTACT_QUERY_STATUSES).optional(),
  starred: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  subject: z.enum(CONTACT_SUBJECTS).optional(),
  search: z.string().trim().max(160).optional(),
  dateFrom: z.string().trim().max(32).optional(),
  dateTo: z.string().trim().max(32).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(5).max(100).default(25),
});

export const queryPatchSchema = z
  .object({
    status: z.enum(CONTACT_QUERY_STATUSES).optional(),
    starred: z.boolean().optional(),
    tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
    notes: z.string().max(4000).optional(),
    blocked: z.boolean().optional(),
    markRead: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const rawReplyPayloadSchema = z.object({
  subject: z.string().trim().min(2, 'Subject is required').max(180).optional(),
  body: z.string().trim().min(2, 'Reply message cannot be empty').max(10_000).optional(),
  message: z.string().trim().min(2, 'Reply message cannot be empty').max(10_000).optional(),
  cc: z.array(safeEmailSchema).max(MAX_RECIPIENTS_PER_FIELD).default([]),
  bcc: z.array(safeEmailSchema).max(MAX_RECIPIENTS_PER_FIELD).default([]),
  attachments: z.array(queryAttachmentInputSchema).max(MAX_ATTACHMENTS_PER_REPLY).default([]),
  scheduledFor: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid scheduled date/time')
    .optional(),
  retryReplyId: z.string().trim().min(1).max(80).optional(),
});

export const queryReplySchema = rawReplyPayloadSchema
  .superRefine((data, ctx) => {
    if (!data.retryReplyId && !data.body && !data.message) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'Reply body is required',
      });
    }
    if (!data.retryReplyId && !data.subject) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['subject'],
        message: 'Subject is required',
      });
    }
  })
  .transform((data) => ({
    subject: data.subject ?? '',
    body: data.body ?? data.message ?? '',
    cc: data.cc,
    bcc: data.bcc,
    attachments: data.attachments,
    scheduledFor: data.scheduledFor,
    retryReplyId: data.retryReplyId,
  }));

export const queryAiDraftSchema = z.object({
  tone: z.enum(AI_REPLY_TONES).default('professional'),
  customInstruction: z.string().trim().max(400).optional(),
});

export const queryBulkActionSchema = z.object({
  ids: z.array(z.string().trim().min(1).max(80)).min(1, 'Select at least one query').max(100),
  action: z.enum(QUERY_BULK_ACTIONS),
});

export const replyTemplateInputSchema = z.object({
  name: z.string().trim().min(2, 'Template name is required').max(80),
  category: z.string().trim().min(2, 'Category is required').max(40).default('General'),
  subject: z.string().trim().min(2, 'Subject template is required').max(180),
  body: z.string().trim().min(5, 'Template body is required').max(6000),
});

export const replyTemplateUpdateSchema = replyTemplateInputSchema.partial().refine(
  (obj) => Object.keys(obj).length > 0,
  { message: 'At least one template field must be updated' },
);
