import { getEnv } from '@/config/env';
import { MAILBOX_BATCH_CHUNK_SIZE } from '@/constants/mailboxes';
import {
  MailboxAuthError,
  type MailAccountContext,
  type MailListPage,
  type MailProvider,
  type MailProviderProfile,
} from '@/lib/mailboxes/provider';
import { sanitizeEmailHtml } from '@/lib/mailboxes/sanitize';
import type { MailboxMessageDetail, MailboxMessageSummary } from '@/types/mailboxes';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

export type FetchImpl = typeof fetch;

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailPart {
  mimeType?: string;
  filename?: string;
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailPart[];
}

interface GmailMessageResponse {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: {
    mimeType?: string;
    headers?: GmailHeader[];
    body?: { size?: number; data?: string };
    parts?: GmailPart[];
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${pad}`, 'base64').toString('utf8');
}

function parseFromHeader(raw: string): { fromName: string; fromEmail: string } {
  const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      fromName: match[1].replace(/^["']|["']$/g, '').trim() || match[2].trim(),
      fromEmail: match[2].trim().toLowerCase(),
    };
  }
  const clean = raw.trim();
  return {
    fromName: clean,
    fromEmail: clean.toLowerCase(),
  };
}

function deriveCategoryFromLabels(labelIds: string[]): string {
  if (labelIds.includes('CATEGORY_PROMOTIONS')) return 'promotions';
  if (labelIds.includes('CATEGORY_SOCIAL')) return 'social';
  if (labelIds.includes('CATEGORY_UPDATES')) return 'updates';
  if (labelIds.includes('CATEGORY_FORUMS')) return 'forums';
  return 'primary';
}

function inspectPartsForAttachments(parts?: GmailPart[]): Array<{
  filename: string;
  mimeType: string;
  size: number;
}> {
  const found: Array<{ filename: string; mimeType: string; size: number }> = [];
  if (!Array.isArray(parts)) return found;
  for (const part of parts) {
    if (part.filename && part.filename.trim().length > 0) {
      found.push({
        filename: part.filename.trim(),
        mimeType: part.mimeType || 'application/octet-stream',
        size: part.body?.size ?? 0,
      });
    }
    if (part.parts) {
      found.push(...inspectPartsForAttachments(part.parts));
    }
  }
  return found;
}

function extractBodyContent(payload?: GmailMessageResponse['payload']): {
  html: string;
  text: string;
} {
  let html = '';
  let text = '';

  const walk = (part?: GmailPart) => {
    if (!part) return;
    if (part.mimeType === 'text/html' && part.body?.data && !html) {
      html = decodeBase64Url(part.body.data);
    } else if (part.mimeType === 'text/plain' && part.body?.data && !text) {
      text = decodeBase64Url(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  if (payload) {
    walk({
      mimeType: payload.mimeType,
      body: payload.body,
      parts: payload.parts,
    });
  }

  return { html, text };
}

function mapGmailSummary(
  msg: GmailMessageResponse,
  ctx: MailAccountContext,
): MailboxMessageSummary {
  const headers = msg.payload?.headers ?? [];
  const getHeader = (name: string) =>
    headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';

  const fromRaw = getHeader('From');
  const { fromName, fromEmail } = parseFromHeader(fromRaw);
  const labelIds = Array.isArray(msg.labelIds) ? msg.labelIds : [];
  const internalDateMs = Number(msg.internalDate ?? 0) || Date.now();
  const attachments = inspectPartsForAttachments(msg.payload?.parts);

  return {
    id: msg.id,
    threadId: msg.threadId,
    accountId: ctx.accountId,
    accountEmail: ctx.email,
    accountColorTag: ctx.colorTag,
    from: fromRaw,
    fromEmail,
    fromName,
    to: getHeader('To'),
    subject: getHeader('Subject') || '(No subject)',
    snippet: msg.snippet ?? '',
    date: new Date(internalDateMs).toISOString(),
    internalDateMs,
    unread: labelIds.includes('UNREAD'),
    starred: labelIds.includes('STARRED'),
    important: labelIds.includes('IMPORTANT'),
    hasAttachment: attachments.length > 0,
    labelIds,
    category: deriveCategoryFromLabels(labelIds),
  };
}

/**
 * Exchanges a stored Google OAuth refresh token for a fresh short-lived access token.
 * Specifically detects `invalid_grant` so the caller can flag the mailbox as needing reconnect.
 */
export async function refreshGoogleAccessToken(
  refreshToken: string,
  fetchImpl: FetchImpl = fetch,
): Promise<{ accessToken: string; expiresIn: number }> {
  const { GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET } = getEnv();
  if (!GOOGLE_OAUTH_CLIENT_ID || !GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new MailboxAuthError(
      'missing_token',
      'Google OAuth offline refresh credentials are not configured on the server.',
      401,
    );
  }

  const body = new URLSearchParams({
    client_id: GOOGLE_OAUTH_CLIENT_ID,
    client_secret: GOOGLE_OAUTH_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    cache: 'no-store',
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !json.access_token) {
    if (json.error === 'invalid_grant') {
      throw new MailboxAuthError(
        'invalid_grant',
        json.error_description || 'Refresh token was revoked or expired (invalid_grant).',
        401,
      );
    }
    throw new MailboxAuthError(
      'token_revoked',
      json.error_description || `Google token refresh failed (${res.status}).`,
      res.status || 401,
    );
  }

  return {
    accessToken: json.access_token,
    expiresIn: json.expires_in ?? 3500,
  };
}

/**
 * Executes a Gmail REST API call with exponential backoff on 429/503 rate limits
 * and classifies 401/403 token & scope failures into typed MailboxAuthError instances.
 */
async function gmailFetchJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  fetchImpl: FetchImpl = fetch,
  maxRetries = 3,
): Promise<T> {
  let attempt = 0;

  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetchImpl(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          ...(init.headers ?? {}),
        },
        signal: controller.signal,
        cache: 'no-store',
      });

      if (res.status === 204) {
        return undefined as T;
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: { code?: number; message?: string; errors?: Array<{ reason?: string }> };
      };

      if (res.ok) {
        return data as T;
      }

      const reason = data.error?.errors?.[0]?.reason ?? '';
      const message = data.error?.message ?? `Gmail API error (${res.status})`;

      if (res.status === 401) {
        throw new MailboxAuthError('token_revoked', message, 401);
      }

      if (res.status === 403 && reason === 'insufficientPermissions') {
        throw new MailboxAuthError(
          'insufficient_scope',
          'This mailbox does not have permanent delete permission granted. Reconnect with the permanent delete toggle enabled.',
          403,
        );
      }

      const isRateLimit =
        res.status === 429 ||
        res.status === 503 ||
        reason === 'rateLimitExceeded' ||
        reason === 'userRateLimitExceeded';

      if (isRateLimit && attempt < maxRetries) {
        attempt += 1;
        const backoffMs = Math.min(4000, 300 * 2 ** attempt + Math.floor(Math.random() * 180));
        await sleep(backoffMs);
        continue;
      }

      throw new Error(message);
    } finally {
      clearTimeout(timer);
    }
  }
}

export class GmailMailProvider implements MailProvider {
  readonly kind = 'gmail' as const;
  private readonly fetchImpl: FetchImpl;

  constructor(fetchImpl: FetchImpl = fetch) {
    this.fetchImpl = fetchImpl;
  }

  async getProfile(accessToken: string): Promise<MailProviderProfile> {
    const data = await gmailFetchJson<{
      emailAddress: string;
      messagesTotal?: number;
      threadsTotal?: number;
    }>(
      `${GMAIL_API_BASE}/profile?fields=emailAddress,messagesTotal,threadsTotal`,
      accessToken,
      { method: 'GET' },
      this.fetchImpl,
    );

    return {
      email: data.emailAddress.toLowerCase(),
      messagesTotal: data.messagesTotal ?? 0,
      threadsTotal: data.threadsTotal ?? 0,
    };
  }

  async listMessages(params: {
    accessToken: string;
    query: string;
    maxResults: number;
    pageToken?: string | null;
  }): Promise<MailListPage> {
    const qs = new URLSearchParams({
      maxResults: String(Math.min(100, Math.max(1, params.maxResults))),
      fields: 'messages(id,threadId),nextPageToken,resultSizeEstimate',
    });
    if (params.query.trim()) qs.set('q', params.query.trim());
    if (params.pageToken) qs.set('pageToken', params.pageToken);

    const data = await gmailFetchJson<{
      messages?: Array<{ id: string; threadId: string }>;
      nextPageToken?: string;
      resultSizeEstimate?: number;
    }>(`${GMAIL_API_BASE}/messages?${qs.toString()}`, params.accessToken, { method: 'GET' }, this.fetchImpl);

    return {
      messageIds: Array.isArray(data.messages) ? data.messages : [],
      nextPageToken: data.nextPageToken ?? null,
      resultSizeEstimate: data.resultSizeEstimate ?? 0,
    };
  }

  async batchGetMessages(
    ctx: MailAccountContext,
    messageIds: string[],
  ): Promise<MailboxMessageSummary[]> {
    if (messageIds.length === 0) return [];

    // Request ONLY minimal metadata fields to stay well within Gmail quota limits
    const metadataFields =
      'id,threadId,snippet,internalDate,labelIds,payload(headers,parts(filename,mimeType,body/size))';
    const results: MailboxMessageSummary[] = [];

    for (let i = 0; i < messageIds.length; i += MAILBOX_BATCH_CHUNK_SIZE) {
      const chunk = messageIds.slice(i, i + MAILBOX_BATCH_CHUNK_SIZE);
      const settled = await Promise.all(
        chunk.map((id) => {
          const qs = new URLSearchParams({
            format: 'metadata',
            fields: metadataFields,
          });
          qs.append('metadataHeaders', 'From');
          qs.append('metadataHeaders', 'To');
          qs.append('metadataHeaders', 'Subject');
          qs.append('metadataHeaders', 'Date');
          return gmailFetchJson<GmailMessageResponse>(
            `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?${qs.toString()}`,
            ctx.accessToken,
            { method: 'GET' },
            this.fetchImpl,
          ).then((raw) => mapGmailSummary(raw, ctx));
        }),
      );
      results.push(...settled);
    }

    return results;
  }

  async getMessageDetail(
    ctx: MailAccountContext,
    messageId: string,
  ): Promise<MailboxMessageDetail> {
    const raw = await gmailFetchJson<GmailMessageResponse>(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(messageId)}?format=full`,
      ctx.accessToken,
      { method: 'GET' },
      this.fetchImpl,
    );

    const summary = mapGmailSummary(raw, ctx);
    const { html, text } = extractBodyContent(raw.payload);
    const sanitized = sanitizeEmailHtml(html);
    const attachments = inspectPartsForAttachments(raw.payload?.parts);

    return {
      ...summary,
      hasAttachment: attachments.length > 0,
      sanitizedHtml: sanitized.htmlBlockedImages,
      sanitizedHtmlWithRemoteImages: sanitized.htmlWithRemoteImages,
      blockedRemoteImageCount: sanitized.blockedRemoteImageCount,
      textBody: text,
      attachments,
    };
  }

  async trashMessages(accessToken: string, messageIds: string[]): Promise<void> {
    if (messageIds.length === 0) return;
    // Gmail batchModify adds TRASH and removes INBOX atomically in 1 API call per batch
    await this.modifyLabels(accessToken, messageIds, ['TRASH'], ['INBOX']);
  }

  async untrashMessages(accessToken: string, messageIds: string[]): Promise<void> {
    if (messageIds.length === 0) return;
    await this.modifyLabels(accessToken, messageIds, ['INBOX'], ['TRASH']);
  }

  async deleteMessagesPermanently(accessToken: string, messageIds: string[]): Promise<void> {
    if (messageIds.length === 0) return;
    // Requires https://mail.google.com/ scope
    for (let i = 0; i < messageIds.length; i += 100) {
      const ids = messageIds.slice(i, i + 100);
      await gmailFetchJson<void>(
        `${GMAIL_API_BASE}/messages/batchDelete`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ ids }),
        },
        this.fetchImpl,
      );
    }
  }

  async modifyLabels(
    accessToken: string,
    messageIds: string[],
    addLabelIds: string[],
    removeLabelIds: string[],
  ): Promise<void> {
    if (messageIds.length === 0) return;
    for (let i = 0; i < messageIds.length; i += 100) {
      const ids = messageIds.slice(i, i + 100);
      await gmailFetchJson<void>(
        `${GMAIL_API_BASE}/messages/batchModify`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            ids,
            addLabelIds,
            removeLabelIds,
          }),
        },
        this.fetchImpl,
      );
    }
  }

  async ensureLabel(accessToken: string, labelName: string): Promise<string> {
    const cleanName = labelName.trim();
    const list = await gmailFetchJson<{ labels?: Array<{ id: string; name: string }> }>(
      `${GMAIL_API_BASE}/labels?fields=labels(id,name)`,
      accessToken,
      { method: 'GET' },
      this.fetchImpl,
    );

    const existing = (list.labels ?? []).find(
      (l) => l.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (existing) return existing.id;

    const created = await gmailFetchJson<{ id: string }>(
      `${GMAIL_API_BASE}/labels`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          labelListVisibility: 'labelShow',
          messageListVisibility: 'show',
        }),
      },
      this.fetchImpl,
    );
    return created.id;
  }
}

export const gmailMailProvider = new GmailMailProvider();
