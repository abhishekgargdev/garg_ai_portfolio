export const CONTACT_SUBJECTS = [
  'Job Opportunity',
  'Freelance',
  'Collaboration',
  'Feedback',
  'Other',
] as const;

export type ContactSubjectValue = (typeof CONTACT_SUBJECTS)[number];

export const CONTACT_QUERY_STATUSES = [
  'new',
  'open',
  'read',
  'replied',
  'archived',
  'spam',
] as const;

export type ContactQueryStatusValue = (typeof CONTACT_QUERY_STATUSES)[number];

export const QUERY_FILTER_BUCKETS = [
  'all',
  'new',
  'open',
  'replied',
  'spam',
  'archived',
  'starred',
] as const;

export type QueryFilterBucket = (typeof QUERY_FILTER_BUCKETS)[number];

export const QUERY_REPLY_STATUSES = ['sent', 'failed', 'scheduled'] as const;
export type QueryReplyStatusValue = (typeof QUERY_REPLY_STATUSES)[number];

export const AI_REPLY_TONES = ['professional', 'friendly', 'short'] as const;
export type AiReplyTone = (typeof AI_REPLY_TONES)[number];

export const QUERY_BULK_ACTIONS = [
  'open',
  'replied',
  'spam',
  'archived',
  'star',
  'unstar',
  'block',
  'delete',
] as const;
export type QueryBulkActionValue = (typeof QUERY_BULK_ACTIONS)[number];

export const MAX_DIRECT_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ATTACHMENTS_PER_REPLY = 5;
export const MAX_RECIPIENTS_PER_FIELD = 10;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
] as const;

export const REPLY_TEMPLATE_VARIABLES = ['{{name}}', '{{subject}}', '{{email}}'] as const;

export const CONTACT_RATE_LIMIT_MAX = 3;
export const CONTACT_RATE_LIMIT_WINDOW_SECONDS = 60 * 60; // 1 hour
export const CONTACT_MESSAGE_MIN_LENGTH = 20;
export const CONTACT_MESSAGE_MAX_LENGTH = 4000;
export const CONTACT_SPAM_SCORE_THRESHOLD = 60;

export const CAPTCHA_PROVIDERS = ['none', 'turnstile', 'hcaptcha'] as const;
export type CaptchaProviderValue = (typeof CAPTCHA_PROVIDERS)[number];

export const DEFAULT_CONTACT_INFO = {
  email: 'abhishekgarg959@gmail.com',
  phone: '+91-8708292063',
  location: 'Kaithal, Haryana, India (Working in Pune · Open to Relocation)',
  availability: 'Open to Senior AI / Full Stack leadership, advisory & select collaborations',
  responseTime: 'Typically responds within 24 hours',
  linkedinUrl: 'https://www.linkedin.com/in/abhishek-garg-89b9611b3',
  githubUrl: 'https://github.com/abhishekgargdev',
} as const;
