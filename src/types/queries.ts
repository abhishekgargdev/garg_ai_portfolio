import type { z } from 'zod';
import type {
  AiReplyTone,
  ContactQueryStatusValue,
  ContactSubjectValue,
  QueryFilterBucket,
  QueryReplyStatusValue,
} from '@/constants/contact';
import type {
  queriesListQuerySchema,
  queryAiDraftSchema,
  queryAttachmentInputSchema,
  queryBulkActionSchema,
  queryPatchSchema,
  queryReplySchema,
  replyTemplateInputSchema,
  replyTemplateUpdateSchema,
} from '@/lib/validators/queries';

export type QueriesListFilterInput = z.infer<typeof queriesListQuerySchema>;
export type QueryPatchInput = z.infer<typeof queryPatchSchema>;
export type QueryReplyInput = z.infer<typeof queryReplySchema>;
export type QueryAttachmentInput = z.infer<typeof queryAttachmentInputSchema>;
export type QueryAiDraftInput = z.infer<typeof queryAiDraftSchema>;
export type QueryBulkActionInput = z.infer<typeof queryBulkActionSchema>;
export type ReplyTemplateInput = z.infer<typeof replyTemplateInputSchema>;
export type ReplyTemplateUpdateInput = z.infer<typeof replyTemplateUpdateSchema>;

export interface QueryAttachmentRecord {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  mode: 'cloudinary' | 'direct';
  url?: string;
}

export interface QueryReplyRecord {
  id: string;
  subject: string;
  body: string;
  cc: string[];
  bcc: string[];
  attachments: QueryAttachmentRecord[];
  scheduledFor: string | null;
  sentAt: string | null;
  messageId: string | null;
  status: QueryReplyStatusValue;
  error: string | null;
  createdAt: string;
}

export interface QueryRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: ContactSubjectValue;
  message: string;
  status: ContactQueryStatusValue;
  starred: boolean;
  tags: string[];
  notes: string;
  replies: QueryReplyRecord[];
  blocked: boolean;
  readAt: string | null;
  source: 'home' | 'contact-page' | 'chatbot';
  conversationId?: string | null;
  spamScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface QueryFolderCounts {
  all: number;
  new: number;
  open: number;
  replied: number;
  spam: number;
  archived: number;
  starred: number;
}

export interface QueriesListResponseData {
  items: QueryRecord[];
  counts: QueryFolderCounts;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  activeBucket: QueryFilterBucket;
}

export interface QueryReplyResponseData {
  query: QueryRecord;
  reply: QueryReplyRecord;
  sent: boolean;
  scheduled: boolean;
  messageId: string | null;
}

export interface AiDraftReplyResult {
  tone: AiReplyTone;
  subject: string;
  body: string;
  flags: string[];
  provider: string;
  modelName: string;
  latencyMs: number;
}

export interface QueryBulkActionResult {
  affectedCount: number;
  action: QueryBulkActionInput['action'];
  counts: QueryFolderCounts;
}

export interface ReplyTemplateRecord {
  id: string;
  name: string;
  category: string;
  subject: string;
  body: string;
  variables: string[];
  createdAt: string;
  updatedAt: string;
}
