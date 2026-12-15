export const MAILBOX_PROVIDERS = ['gmail', 'imap'] as const;
export type MailboxProviderType = (typeof MAILBOX_PROVIDERS)[number];

export const MAILBOX_ACCOUNT_STATUSES = [
  'connected',
  'needs_reconnect',
  'token_revoked',
  'error',
] as const;
export type MailboxAccountStatus = (typeof MAILBOX_ACCOUNT_STATUSES)[number];

export const MAILBOX_CATEGORIES = [
  'promotions',
  'social',
  'updates',
  'forums',
  'primary',
] as const;
export type MailboxCategory = (typeof MAILBOX_CATEGORIES)[number];

export const CLEANUP_ACTIONS = ['trash', 'delete'] as const;
export type CleanupAction = (typeof CLEANUP_ACTIONS)[number];

export const BULK_EMAIL_ACTIONS = [
  'trash',
  'archive',
  'mark_read',
  'mark_unread',
  'add_label',
] as const;
export type BulkEmailAction = (typeof BULK_EMAIL_ACTIONS)[number];

export const GMAIL_DEFAULT_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
export const GMAIL_PERMANENT_DELETE_SCOPE = 'https://mail.google.com/';

/**
 * Semantic color tag tokens assigned to connected mailboxes in the unified inbox.
 */
export const MAILBOX_COLOR_TAGS = [
  { id: 'teal', label: 'Teal', dotClass: 'bg-teal-400', badgeClass: 'border-teal-500/40 bg-teal-500/15 text-teal-300' },
  { id: 'sky', label: 'Sky', dotClass: 'bg-sky-400', badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
  { id: 'violet', label: 'Violet', dotClass: 'bg-violet-400', badgeClass: 'border-violet-500/40 bg-violet-500/15 text-violet-300' },
  { id: 'amber', label: 'Amber', dotClass: 'bg-amber-400', badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300' },
  { id: 'emerald', label: 'Emerald', dotClass: 'bg-emerald-400', badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' },
  { id: 'rose', label: 'Rose', dotClass: 'bg-rose-400', badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300' },
] as const;

export type MailboxColorTagId = (typeof MAILBOX_COLOR_TAGS)[number]['id'];

export const MAILBOX_HARD_CAP_DEFAULT = 100;
export const MAILBOX_HARD_CAP_MAX = 500;
export const MAILBOX_PREVIEW_LIMIT = 20;
export const MAILBOX_INBOX_PAGE_SIZE = 25;
export const MAILBOX_UNDO_WINDOW_DAYS = 30;
export const MAILBOX_CRON_TIME_BUDGET_MS = 22_000;
export const MAILBOX_BATCH_CHUNK_SIZE = 10;

export interface CleanupRulePreset {
  id: string;
  label: string;
  description: string;
  rule: {
    name: string;
    action: CleanupAction;
    maxPerRun: number;
    dryRun: boolean;
    conditions: {
      fromContains: string[];
      fromDomains: string[];
      subjectContains: string[];
      categories: MailboxCategory[];
      hasLabel: string[];
      olderThanDays: number;
      unreadOnly: boolean;
      excludeStarred: boolean;
      excludeImportant: boolean;
      excludeSenders: string[];
    };
  };
}

export const CLEANUP_RULE_PRESETS: CleanupRulePreset[] = [
  {
    id: 'promotions-30d',
    label: 'Promotions older than 30 days',
    description: 'Trashes promotional offers and marketing blasts older than 30 days while preserving starred & important emails.',
    rule: {
      name: 'Promotions older than 30 days',
      action: 'trash',
      maxPerRun: 50,
      dryRun: true,
      conditions: {
        fromContains: [],
        fromDomains: [],
        subjectContains: [],
        categories: ['promotions'],
        hasLabel: [],
        olderThanDays: 30,
        unreadOnly: false,
        excludeStarred: true,
        excludeImportant: true,
        excludeSenders: [],
      },
    },
  },
  {
    id: 'social-14d',
    label: 'Social older than 14 days',
    description: 'Clears social network digests and follow alerts after two weeks.',
    rule: {
      name: 'Social notifications older than 14 days',
      action: 'trash',
      maxPerRun: 50,
      dryRun: true,
      conditions: {
        fromContains: [],
        fromDomains: [],
        subjectContains: [],
        categories: ['social'],
        hasLabel: [],
        olderThanDays: 14,
        unreadOnly: false,
        excludeStarred: true,
        excludeImportant: true,
        excludeSenders: [],
      },
    },
  },
  {
    id: 'unread-newsletters-21d',
    label: 'Newsletters I never open',
    description: 'Trashes unread newsletter digests older than 21 days without touching opened or starred editions.',
    rule: {
      name: 'Unread newsletters older than 21 days',
      action: 'trash',
      maxPerRun: 40,
      dryRun: true,
      conditions: {
        fromContains: ['newsletter', 'digest', 'substack'],
        fromDomains: [],
        subjectContains: ['digest', 'weekly', 'newsletter'],
        categories: ['promotions', 'updates'],
        hasLabel: [],
        olderThanDays: 21,
        unreadOnly: true,
        excludeStarred: true,
        excludeImportant: true,
        excludeSenders: [],
      },
    },
  },
  {
    id: 'app-notifications-14d',
    label: 'Notifications from specific apps',
    description: 'Cleans automated no-reply app alerts older than 14 days from noisy services.',
    rule: {
      name: 'Automated app notifications older than 14 days',
      action: 'trash',
      maxPerRun: 50,
      dryRun: true,
      conditions: {
        fromContains: ['noreply', 'no-reply', 'notifications'],
        fromDomains: ['github.com', 'jira.atlassian.com', 'vercel.com'],
        subjectContains: [],
        categories: ['updates'],
        hasLabel: [],
        olderThanDays: 14,
        unreadOnly: true,
        excludeStarred: true,
        excludeImportant: true,
        excludeSenders: [],
      },
    },
  },
  {
    id: 'specific-senders-all-trash',
    label: 'Trash all emails from specific senders',
    description: 'Moves ALL messages (read & unread, any age) from the sender email addresses you add directly to Trash (30-day recoverable).',
    rule: {
      name: 'Trash all emails from selected senders',
      action: 'trash',
      maxPerRun: 100,
      dryRun: false,
      conditions: {
        fromContains: [],
        fromDomains: [],
        subjectContains: [],
        categories: [],
        hasLabel: [],
        olderThanDays: 0,
        unreadOnly: false,
        excludeStarred: true,
        excludeImportant: true,
        excludeSenders: [],
      },
    },
  },
];
