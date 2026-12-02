import type { z } from 'zod';
import type {
  CleanupAction,
  MailboxAccountStatus,
  MailboxColorTagId,
  MailboxProviderType,
} from '@/constants/mailboxes';
import type {
  cleanupRuleConditionsSchema,
  cleanupRuleCreateSchema,
  cleanupRulePatchSchema,
  cleanupRunFilterSchema,
  mailboxAccountPatchSchema,
  mailboxAutomationSettingsPatchSchema,
  mailboxAutomationSettingsSchema,
  mailboxBulkActionSchema,
  mailboxConnectSchema,
  mailboxMessagesQuerySchema,
} from '@/lib/validators/mailboxes';

export type MailboxConnectInput = z.infer<typeof mailboxConnectSchema>;
export type MailboxAccountPatchInput = z.infer<typeof mailboxAccountPatchSchema>;
export type MailboxMessagesQueryInput = z.infer<typeof mailboxMessagesQuerySchema>;
export type MailboxBulkActionInput = z.infer<typeof mailboxBulkActionSchema>;
export type CleanupRuleConditions = z.infer<typeof cleanupRuleConditionsSchema>;
export type CleanupRuleCreateInput = z.infer<typeof cleanupRuleCreateSchema>;
export type CleanupRulePatchInput = z.infer<typeof cleanupRulePatchSchema>;
export type CleanupRunFilterInput = z.infer<typeof cleanupRunFilterSchema>;
export type MailboxAutomationSettings = z.infer<typeof mailboxAutomationSettingsSchema>;
export type MailboxAutomationSettingsPatchInput = z.infer<
  typeof mailboxAutomationSettingsPatchSchema
>;

export interface MailboxAccountRecord {
  id: string;
  provider: MailboxProviderType;
  email: string;
  displayName: string;
  avatarUrl: string;
  colorTag: MailboxColorTagId;
  status: MailboxAccountStatus;
  statusReason: string | null;
  scopes: string[];
  permanentDeleteGranted: boolean;
  hasOfflineRefreshToken: boolean;
  messagesTotal: number;
  threadsTotal: number;
  lastSyncAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MailboxMessageSummary {
  id: string;
  threadId: string;
  accountId: string;
  accountEmail: string;
  accountColorTag: MailboxColorTagId;
  from: string;
  fromEmail: string;
  fromName: string;
  to: string;
  subject: string;
  snippet: string;
  date: string;
  internalDateMs: number;
  unread: boolean;
  starred: boolean;
  important: boolean;
  hasAttachment: boolean;
  labelIds: string[];
  category: string;
}

export interface MailboxMessageDetail extends MailboxMessageSummary {
  sanitizedHtml: string;
  sanitizedHtmlWithRemoteImages: string;
  blockedRemoteImageCount: number;
  textBody: string;
  attachments: Array<{
    filename: string;
    mimeType: string;
    size: number;
  }>;
}

export interface UnifiedInboxResponseData {
  messages: MailboxMessageSummary[];
  nextPageTokens: Record<string, string | null>;
  hasMore: boolean;
  accountErrors: Array<{
    accountId: string;
    email: string;
    code: string;
    message: string;
  }>;
}

export interface CleanupRuleRecord {
  id: string;
  name: string;
  accountIds: string[];
  allAccounts: boolean;
  enabled: boolean;
  conditions: CleanupRuleConditions;
  action: CleanupAction;
  maxPerRun: number;
  dryRun: boolean;
  firstRunCompleted: boolean;
  plainSummary: string;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupRuleTestResult {
  ruleId: string;
  plainSummary: string;
  gmailQuery: string;
  totalMatched: number;
  perAccountCounts: Array<{
    accountId: string;
    email: string;
    matched: number;
    error?: string;
  }>;
  preview: MailboxMessageSummary[];
}

export interface CleanupRunRecord {
  id: string;
  accountId: string;
  accountEmail: string;
  ruleId: string;
  ruleName: string;
  action: CleanupAction;
  matched: number;
  trashed: number;
  deleted: number;
  errors: string[];
  dryRun: boolean;
  forcedFirstRunDryRun: boolean;
  trashedMessageIds: string[];
  undoAvailableUntil: string | null;
  undoneAt: string | null;
  startedAt: string;
  durationMs: number;
}

export interface MailboxesOverviewData {
  accounts: MailboxAccountRecord[];
  rules: CleanupRuleRecord[];
  settings: MailboxAutomationSettings;
  recentRunsCount: number;
  googleRedirectUri?: string;
}
