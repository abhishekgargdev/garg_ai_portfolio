import type { MailboxColorTagId, MailboxProviderType } from '@/constants/mailboxes';
import type { MailboxMessageDetail, MailboxMessageSummary } from '@/types/mailboxes';

export type MailboxAuthErrorCode = 'invalid_grant' | 'token_revoked' | 'missing_token' | 'insufficient_scope';

export class MailboxAuthError extends Error {
  readonly code: MailboxAuthErrorCode;
  readonly status: number;

  constructor(code: MailboxAuthErrorCode, message: string, status = 401) {
    super(message);
    this.name = 'MailboxAuthError';
    this.code = code;
    this.status = status;
  }
}

export interface MailProviderProfile {
  email: string;
  messagesTotal: number;
  threadsTotal: number;
}

export interface MailListPage {
  messageIds: Array<{ id: string; threadId: string }>;
  nextPageToken: string | null;
  resultSizeEstimate: number;
}

export interface MailAccountContext {
  accountId: string;
  email: string;
  colorTag: MailboxColorTagId;
  accessToken: string;
}

/**
 * Provider-agnostic mailbox contract so Gmail is implemented now and IMAP can be plugged
 * into the exact same service/UI pipeline later without refactoring.
 */
export interface MailProvider {
  readonly kind: MailboxProviderType;

  getProfile(accessToken: string): Promise<MailProviderProfile>;

  listMessages(params: {
    accessToken: string;
    query: string;
    maxResults: number;
    pageToken?: string | null;
  }): Promise<MailListPage>;

  batchGetMessages(
    ctx: MailAccountContext,
    messageIds: string[],
  ): Promise<MailboxMessageSummary[]>;

  getMessageDetail(
    ctx: MailAccountContext,
    messageId: string,
  ): Promise<MailboxMessageDetail>;

  trashMessages(accessToken: string, messageIds: string[]): Promise<void>;

  untrashMessages(accessToken: string, messageIds: string[]): Promise<void>;

  deleteMessagesPermanently(accessToken: string, messageIds: string[]): Promise<void>;

  modifyLabels(
    accessToken: string,
    messageIds: string[],
    addLabelIds: string[],
    removeLabelIds: string[],
  ): Promise<void>;

  ensureLabel(accessToken: string, labelName: string): Promise<string>;
}
