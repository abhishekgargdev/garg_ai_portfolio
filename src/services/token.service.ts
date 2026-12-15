import crypto from 'node:crypto';
import { getEnv, getPublicSiteUrl } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import {
  CONNECTION_ALERT_STATUSES,
  GOOGLE_DEFAULT_CONNECTION_SCOPES,
  GOOGLE_OAUTH_ENDPOINTS,
  GOOGLE_PERMANENT_DELETE_SCOPE,
  LINKEDIN_EXPIRING_THRESHOLD_DAYS,
  LINKEDIN_OAUTH_ENDPOINTS,
  TOKEN_EXPIRY_BUFFER_MS,
  TOKEN_LOCK_POLL_INTERVAL_MS,
  TOKEN_LOCK_WAIT_MAX_MS,
  TOKEN_MAX_CONSECUTIVE_FAILURES,
  TOKEN_MAX_TRANSIENT_RETRIES,
  TOKEN_OAUTH_STATE_TTL_SECONDS,
  TOKEN_REFRESH_LOCK_TTL_SECONDS,
  type ConnectedAccountStatus,
} from '@/constants/connections';
import { ERROR_CODES } from '@/constants/errors';
import { LINKEDIN_OAUTH_SCOPES } from '@/constants/linkedin';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import profileSample from '@/data/samples/profile.json';
import {
  decryptSecret,
  encryptSecret,
  generateOAuthStateId,
  generatePkcePair,
  getCurrentTokenVersion,
  sanitizeErrorMessage,
  verifyOAuthState,
} from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import {
  buildLinkedinAuthUrl,
  exchangeLinkedinAuthCode,
  fetchLinkedinUserInfo,
  isLinkedinOAuthConfigured,
} from '@/lib/linkedin/api';
import { logger } from '@/lib/logger';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { getRedis } from '@/lib/redis';
import {
  connectedAccountRepository,
  toConnectedAccountDto,
  type ConnectedAccountWithSecrets,
} from '@/repositories/connected-account.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { mailboxRepository } from '@/repositories/mailbox.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import type {
  ConnectedAccountDto,
  ConnectedAccountPatchInput,
  ConnectionHealthSummary,
  ConnectionsOverviewData,
} from '@/types/connections';

export interface ProviderTokenRefreshResult {
  accessToken: string;
  expiresIn: number;
  refreshToken?: string | null;
  refreshTokenExpiresIn?: number | null;
  scopes?: string[];
}

export class ProviderTokenError extends Error {
  readonly code: 'invalid_grant' | 'transient' | 'unauthorized' | 'provider_error';
  readonly statusCode: number;

  constructor(
    code: 'invalid_grant' | 'transient' | 'unauthorized' | 'provider_error',
    message: string,
    statusCode = 502,
  ) {
    super(sanitizeErrorMessage(message));
    this.name = 'ProviderTokenError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface TokenAlertPayload {
  account: ConnectedAccountWithSecrets;
  severity: 'warning' | 'error';
  heading: string;
  message: string;
  reason?: string;
  daysRemaining?: number | null;
}

export interface TokenServiceDeps {
  repository: typeof connectedAccountRepository;
  redis: ReturnType<typeof getRedis>;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  refreshGoogle: (refreshToken: string) => Promise<ProviderTokenRefreshResult>;
  refreshLinkedin: (refreshToken: string) => Promise<ProviderTokenRefreshResult>;
  verifyGoogleProfile: (accessToken: string) => Promise<{
    email: string;
    messagesTotal: number;
    threadsTotal: number;
  }>;
  verifyLinkedinProfile: (accessToken: string) => Promise<{
    sub: string;
    memberUrn: string;
    name: string;
    email: string;
    picture: string;
  }>;
  revokeGoogleToken: (token: string) => Promise<void>;
  revokeLinkedinToken: (token: string) => Promise<void>;
  notifyAdmin: (payload: TokenAlertPayload) => Promise<void>;
}

interface StoredGoogleOAuthState {
  provider: 'google';
  actorEmail: string;
  redirectUri: string;
  codeVerifier: string;
  reconnectAccountId?: string;
  permanentDeleteOptIn: boolean;
  createdAt: number;
}

interface StoredLinkedinOAuthState {
  provider: 'linkedin';
  actorEmail: string;
  redirectUri: string;
  reconnectAccountId?: string;
  createdAt: number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isGoogleOAuthConfigured(): boolean {
  const { GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET } = getEnv();
  return Boolean(GOOGLE_OAUTH_CLIENT_ID && GOOGLE_OAUTH_CLIENT_SECRET);
}

/**
 * Resolves a safe redirect URI for OAuth callbacks.
 * Honors an explicit env override (`GOOGLE_OAUTH_REDIRECT_URI` / `LINKEDIN_REDIRECT_URI`) when valid,
 * otherwise derives the callback URL from the active HTTPS or localhost origin.
 */
function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export function resolveOAuthRedirectUri(
  path: string,
  requestedOrigin?: string | null,
  explicitOverride?: string | null,
): string {
  let validRequestedOrigin: URL | null = null;
  if (requestedOrigin) {
    try {
      const parsedOrigin = new URL(requestedOrigin);
      const isHttps = parsedOrigin.protocol === 'https:';
      const isLocal = parsedOrigin.protocol === 'http:' && isLocalHostname(parsedOrigin.hostname);
      if (isHttps || isLocal) {
        validRequestedOrigin = parsedOrigin;
      }
    } catch {
      validRequestedOrigin = null;
    }
  }

  const override = explicitOverride?.trim().replace(/^['"]|['"]$/g, '');
  if (override) {
    try {
      const parsed = new URL(override);
      const isHttps = parsed.protocol === 'https:';
      const isLocal = parsed.protocol === 'http:' && isLocalHostname(parsed.hostname);
      const overrideIsLocal = isLocalHostname(parsed.hostname);
      const requestedIsRemoteHttps =
        Boolean(validRequestedOrigin) &&
        validRequestedOrigin!.protocol === 'https:' &&
        !isLocalHostname(validRequestedOrigin!.hostname);

      if ((isHttps || isLocal) && !(overrideIsLocal && requestedIsRemoteHttps)) {
        return parsed.toString();
      }
    } catch {
      // Fallback to origin / public site URL
    }
  }

  if (validRequestedOrigin) {
    return `${validRequestedOrigin.origin}${path}`;
  }
  return `${getPublicSiteUrl()}${path}`;
}

async function defaultRefreshGoogle(refreshToken: string): Promise<ProviderTokenRefreshResult> {
  const { GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET } = getEnv();
  if (!GOOGLE_OAUTH_CLIENT_ID || !GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new ProviderTokenError(
      'provider_error',
      'GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET must be configured.',
      503,
    );
  }

  let res: Response;
  try {
    res = await fetch(GOOGLE_OAUTH_ENDPOINTS.TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: GOOGLE_OAUTH_CLIENT_ID,
        client_secret: GOOGLE_OAUTH_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
      cache: 'no-store',
    });
  } catch (err) {
    throw new ProviderTokenError(
      'transient',
      err instanceof Error ? err.message : 'Network error reaching Google token endpoint.',
      503,
    );
  }

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (res.ok && json.access_token) {
    return {
      accessToken: json.access_token,
      expiresIn: typeof json.expires_in === 'number' ? json.expires_in : 3599,
      refreshToken: json.refresh_token ?? null,
      scopes: json.scope ? json.scope.split(/\s+/).filter(Boolean) : undefined,
    };
  }

  const message = json.error_description || json.error || `Google token refresh HTTP ${res.status}`;
  if (json.error === 'invalid_grant' || json.error === 'invalid_token') {
    throw new ProviderTokenError('invalid_grant', message, 401);
  }
  if (res.status === 429 || res.status >= 500) {
    throw new ProviderTokenError('transient', message, res.status);
  }
  throw new ProviderTokenError('provider_error', message, res.status || 502);
}

async function defaultRefreshLinkedin(refreshToken: string): Promise<ProviderTokenRefreshResult> {
  const { LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET } = getEnv();
  if (!LINKEDIN_CLIENT_ID || !LINKEDIN_CLIENT_SECRET) {
    throw new ProviderTokenError(
      'provider_error',
      'LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET must be configured.',
      503,
    );
  }

  let res: Response;
  try {
    res = await fetch(LINKEDIN_OAUTH_ENDPOINTS.TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: LINKEDIN_CLIENT_ID,
        client_secret: LINKEDIN_CLIENT_SECRET,
      }).toString(),
      cache: 'no-store',
    });
  } catch (err) {
    throw new ProviderTokenError(
      'transient',
      err instanceof Error ? err.message : 'Network error reaching LinkedIn token endpoint.',
      503,
    );
  }

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    refresh_token_expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (res.ok && json.access_token) {
    return {
      accessToken: json.access_token,
      expiresIn: typeof json.expires_in === 'number' ? json.expires_in : 60 * 24 * 60 * 60,
      refreshToken: json.refresh_token ?? null,
      refreshTokenExpiresIn:
        typeof json.refresh_token_expires_in === 'number' ? json.refresh_token_expires_in : null,
      scopes: json.scope ? json.scope.split(/[\s,]+/).filter(Boolean) : undefined,
    };
  }

  const message = json.error_description || json.error || `LinkedIn token refresh HTTP ${res.status}`;
  if (json.error === 'invalid_grant' || json.error === 'invalid_refresh_token') {
    throw new ProviderTokenError('invalid_grant', message, 401);
  }
  if (res.status === 429 || res.status >= 500) {
    throw new ProviderTokenError('transient', message, res.status);
  }
  throw new ProviderTokenError('provider_error', message, res.status || 502);
}

async function defaultVerifyGoogleProfile(accessToken: string): Promise<{
  email: string;
  messagesTotal: number;
  threadsTotal: number;
}> {
  const res = await fetch(
    `${GOOGLE_OAUTH_ENDPOINTS.GMAIL_PROFILE}?fields=emailAddress,messagesTotal,threadsTotal`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    },
  );
  const json = (await res.json().catch(() => ({}))) as {
    emailAddress?: string;
    messagesTotal?: number;
    threadsTotal?: number;
    error?: { message?: string };
  };

  if (res.status === 401) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      sanitizeErrorMessage(json.error?.message || 'Google access token rejected (401).'),
      401,
    );
  }
  if (!res.ok || !json.emailAddress) {
    throw new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      sanitizeErrorMessage(json.error?.message || `Gmail users.getProfile failed (${res.status}).`),
      502,
    );
  }

  return {
    email: json.emailAddress.toLowerCase(),
    messagesTotal: json.messagesTotal ?? 0,
    threadsTotal: json.threadsTotal ?? 0,
  };
}

async function defaultRevokeGoogleToken(token: string): Promise<void> {
  await fetch(GOOGLE_OAUTH_ENDPOINTS.REVOKE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }).toString(),
    cache: 'no-store',
  }).catch((err) =>
    logger.warn('Best-effort Google token revoke failed', {
      error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
    }),
  );
}

async function defaultRevokeLinkedinToken(token: string): Promise<void> {
  const { LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET } = getEnv();
  if (!LINKEDIN_CLIENT_ID || !LINKEDIN_CLIENT_SECRET) return;
  await fetch(LINKEDIN_OAUTH_ENDPOINTS.REVOKE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: LINKEDIN_CLIENT_ID,
      client_secret: LINKEDIN_CLIENT_SECRET,
      token,
    }).toString(),
    cache: 'no-store',
  }).catch((err) =>
    logger.warn('Best-effort LinkedIn token revoke failed', {
      error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
    }),
  );
}

async function defaultNotifyAdmin(payload: TokenAlertPayload): Promise<void> {
  const { account, severity, heading, message, reason, daysRemaining } = payload;
  const providerLabel = account.provider === 'google' ? 'Google (Gmail)' : 'LinkedIn';
  const accountLabel = account.email || account.name || account.externalId;
  const reconnectPath = `${ADMIN_ROUTES.CONNECTIONS}?reconnect=${encodeURIComponent(account.id)}`;
  const reconnectUrl = `${getPublicSiteUrl()}${reconnectPath}`;

  await notificationRepository
    .create({
      type: 'security',
      severity,
      title: heading,
      message,
      href: reconnectPath,
    })
    .catch((err) =>
      logger.warn('Failed to write in-app connection alert notification', {
        accountId: account.id,
        error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
      }),
    );

  const recipient = getEnv().ADMIN_EMAIL;
  if (account.alertByEmail && recipient && isMailerConfigured()) {
    await sendMail({
      to: recipient,
      subject: `[Action Required] ${heading}`,
      template: 'token-expiring',
      data: {
        heading,
        message,
        providerLabel,
        accountLabel,
        statusLabel: account.status.replace('_', ' '),
        expiresAtLabel: account.accessTokenExpiresAt
          ? new Date(account.accessTokenExpiresAt).toUTCString()
          : null,
        daysRemaining: daysRemaining ?? null,
        reason: reason ?? account.lastError ?? null,
        reconnectUrl,
      },
    }).catch((err) =>
      logger.warn('Failed to send token-expiring alert email', {
        accountId: account.id,
        error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
      }),
    );
  }
}

export function isUnauthorizedProviderError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { statusCode?: unknown; status?: unknown; code?: unknown };
  if (candidate.statusCode === 401 || candidate.status === 401) return true;
  if (candidate.code === 'token_revoked' || candidate.code === 'invalid_grant') return true;
  return false;
}

export function computeConnectionHealthSummary(
  accounts: ConnectedAccountDto[],
): ConnectionHealthSummary {
  let active = 0;
  let expiring = 0;
  let needsReconnect = 0;
  let revoked = 0;
  let error = 0;

  for (const acc of accounts) {
    if (acc.status === 'active') active += 1;
    else if (acc.status === 'expiring') expiring += 1;
    else if (acc.status === 'needs_reconnect') needsReconnect += 1;
    else if (acc.status === 'revoked') revoked += 1;
    else if (acc.status === 'error') error += 1;
  }

  return {
    total: accounts.length,
    active,
    expiring,
    needsReconnect,
    revoked,
    error,
    attentionCount: expiring + needsReconnect + revoked + error,
  };
}

export class TokenService {
  private readonly deps: TokenServiceDeps;

  constructor(overrides?: Partial<TokenServiceDeps>) {
    this.deps = {
      repository: overrides?.repository ?? connectedAccountRepository,
      redis: overrides?.redis ?? getRedis(),
      now: overrides?.now ?? (() => new Date()),
      sleep: overrides?.sleep ?? defaultSleep,
      refreshGoogle: overrides?.refreshGoogle ?? defaultRefreshGoogle,
      refreshLinkedin: overrides?.refreshLinkedin ?? defaultRefreshLinkedin,
      verifyGoogleProfile: overrides?.verifyGoogleProfile ?? defaultVerifyGoogleProfile,
      verifyLinkedinProfile: overrides?.verifyLinkedinProfile ?? fetchLinkedinUserInfo,
      revokeGoogleToken: overrides?.revokeGoogleToken ?? defaultRevokeGoogleToken,
      revokeLinkedinToken: overrides?.revokeLinkedinToken ?? defaultRevokeLinkedinToken,
      notifyAdmin: overrides?.notifyAdmin ?? defaultNotifyAdmin,
    };
  }

  private hasFreshAccessToken(account: ConnectedAccountWithSecrets, nowMs: number): boolean {
    if (!account.accessTokenEnc) return false;
    if (account.status === 'needs_reconnect' || account.status === 'revoked') return false;
    if (!account.accessTokenExpiresAt) return true;
    const expiresMs = Date.parse(account.accessTokenExpiresAt);
    if (Number.isNaN(expiresMs)) return false;
    return expiresMs - nowMs > TOKEN_EXPIRY_BUFFER_MS;
  }

  /**
   * Returns a valid plaintext access token for the specified ConnectedAccount.
   * Refreshes automatically when expiring within 5 minutes (or when `forceRefresh` is true),
   * guarded by a per-account Redis distributed lock so concurrent callers refresh only once.
   */
  async getValidAccessToken(
    accountId: string,
    options?: { forceRefresh?: boolean },
  ): Promise<string> {
    const forceRefresh = Boolean(options?.forceRefresh);
    const initial = await this.deps.repository.findByIdWithSecrets(accountId);
    if (!initial) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
    }

    const nowMs = this.deps.now().getTime();
    if (!forceRefresh && this.hasFreshAccessToken(initial, nowMs)) {
      void this.deps.repository.updateById(initial.id, { lastUsedAt: this.deps.now() });
      return decryptSecret(initial.accessTokenEnc);
    }

    // Acquire per-account distributed refresh lock (SET NX EX 30)
    const lockKey = CACHE_KEYS.tokenRefreshLock(accountId);
    const lockOwner = crypto.randomUUID();
    const acquired = await this.deps.redis.set(lockKey, lockOwner, {
      nx: true,
      ex: TOKEN_REFRESH_LOCK_TTL_SECONDS,
    });

    if (acquired !== 'OK') {
      // Another worker is refreshing this account — wait for it to finish and reuse the new token
      const deadline = Date.now() + TOKEN_LOCK_WAIT_MAX_MS;
      while (Date.now() < deadline) {
        await this.deps.sleep(TOKEN_LOCK_POLL_INTERVAL_MS);
        const lockVal = await this.deps.redis.get<string>(lockKey);
        const latest = await this.deps.repository.findByIdWithSecrets(accountId);
        if (!latest) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account was removed.', 404);
        }
        if (!lockVal || this.hasFreshAccessToken(latest, this.deps.now().getTime())) {
          if (latest.status === 'needs_reconnect' || latest.status === 'revoked') {
            throw new AppError(
              ERROR_CODES.UNAUTHORIZED,
              latest.lastError || `Account ${latest.email || latest.name} needs reconnect.`,
              401,
            );
          }
          if (this.hasFreshAccessToken(latest, this.deps.now().getTime())) {
            void this.deps.repository.updateById(latest.id, { lastUsedAt: this.deps.now() });
            return decryptSecret(latest.accessTokenEnc);
          }
          break;
        }
      }
      // Lock timed out or released without refresh — retry once to take over cleanly
      const retryAcquire = await this.deps.redis.set(lockKey, lockOwner, {
        nx: true,
        ex: TOKEN_REFRESH_LOCK_TTL_SECONDS,
      });
      if (retryAcquire !== 'OK') {
        const latest = await this.deps.repository.findByIdWithSecrets(accountId);
        if (latest && this.hasFreshAccessToken(latest, this.deps.now().getTime())) {
          return decryptSecret(latest.accessTokenEnc);
        }
        throw new AppError(
          ERROR_CODES.INTERNAL_ERROR,
          'Timed out waiting for concurrent token refresh lock.',
          503,
        );
      }
    }

    try {
      const latest = await this.deps.repository.findByIdWithSecrets(accountId);
      if (!latest) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
      }

      if (!forceRefresh && this.hasFreshAccessToken(latest, this.deps.now().getTime())) {
        void this.deps.repository.updateById(latest.id, { lastUsedAt: this.deps.now() });
        return decryptSecret(latest.accessTokenEnc);
      }

      const refreshed =
        latest.provider === 'google'
          ? await this.refreshGoogleToken(latest)
          : await this.refreshLinkedInToken(latest);

      void this.deps.repository.updateById(latest.id, { lastUsedAt: this.deps.now() });
      return refreshed.accessToken;
    } finally {
      const currentOwner = await this.deps.redis.get<string>(lockKey).catch(() => null);
      if (currentOwner === lockOwner) {
        await this.deps.redis.del(lockKey).catch(() => undefined);
      }
    }
  }

  /**
   * Refreshes a Google OAuth access token via grant_type=refresh_token.
   * Retries transient errors up to 3x with exponential backoff; NEVER retries `invalid_grant`.
   */
  async refreshGoogleToken(
    account: ConnectedAccountWithSecrets,
  ): Promise<{ accessToken: string; account: ConnectedAccountWithSecrets }> {
    if (!account.refreshTokenEnc) {
      const reason = 'Missing Google offline refresh token. Reconnect with consent to grant offline access.';
      const updated = await this.markNeedsReconnect(account, reason);
      throw new AppError(ERROR_CODES.UNAUTHORIZED, updated.lastError ?? reason, 401);
    }

    const refreshToken = decryptSecret(account.refreshTokenEnc);
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < TOKEN_MAX_TRANSIENT_RETRIES; attempt += 1) {
      try {
        const result = await this.deps.refreshGoogle(refreshToken);
        const now = this.deps.now();
        const accessTokenExpiresAt = new Date(now.getTime() + result.expiresIn * 1000);
        const tokenVersion = getCurrentTokenVersion();

        const patch: Parameters<typeof connectedAccountRepository.updateById>[1] = {
          accessTokenEnc: encryptSecret(result.accessToken),
          accessTokenExpiresAt,
          status: 'active',
          lastRefreshAt: now,
          lastError: null,
          refreshFailureCount: 0,
          tokenVersion,
          lastReminderLevelSent: null,
        };

        // Save rotated refresh token when Google issues a new one
        if (result.refreshToken) {
          patch.refreshTokenEnc = encryptSecret(result.refreshToken);
        }
        if (result.scopes && result.scopes.length > 0) {
          patch.scopes = result.scopes;
        }

        const updated = (await this.deps.repository.updateById(account.id, patch)) ?? account;
        if (updated.email) {
          await mailboxRepository.healStatusByEmail(updated.email).catch(() => undefined);
        }
        return { accessToken: result.accessToken, account: updated };
      } catch (err) {
        lastErr = err;

        // NEVER retry invalid_grant — immediately require reconnect and alert admin
        if (err instanceof ProviderTokenError && err.code === 'invalid_grant') {
          await this.markNeedsReconnect(account, err.message);
          throw new AppError(ERROR_CODES.UNAUTHORIZED, err.message, 401);
        }

        const isTransient = err instanceof ProviderTokenError && err.code === 'transient';
        if (isTransient && attempt < TOKEN_MAX_TRANSIENT_RETRIES - 1) {
          const delayMs = 250 * 2 ** attempt;
          await this.deps.sleep(delayMs);
          continue;
        }
        break;
      }
    }

    const sanitized = sanitizeErrorMessage(
      lastErr instanceof Error ? lastErr.message : 'Google token refresh failed.',
    );
    const nextFailures = account.refreshFailureCount + 1;
    const nextStatus: ConnectedAccountStatus =
      nextFailures >= TOKEN_MAX_CONSECUTIVE_FAILURES ? 'error' : account.status;

    const updated =
      (await this.deps.repository.updateById(account.id, {
        refreshFailureCount: nextFailures,
        lastError: sanitized,
        status: nextStatus,
      })) ?? account;

    if (nextFailures >= TOKEN_MAX_CONSECUTIVE_FAILURES) {
      await this.deps.notifyAdmin({
        account: updated,
        severity: 'error',
        heading: `Google token refresh failing (${account.email || account.name})`,
        message: `Google token refresh has failed ${nextFailures} consecutive times. Check OAuth credentials or reconnect the account.`,
        reason: sanitized,
      });
    }

    throw new AppError(ERROR_CODES.UNAUTHORIZED, sanitized, 502);
  }

  /**
   * Refreshes a LinkedIn token when a partner refresh token exists; otherwise evaluates
   * 60-day access token expiry without attempting refresh.
   */
  async refreshLinkedInToken(
    account: ConnectedAccountWithSecrets,
  ): Promise<{ accessToken: string; account: ConnectedAccountWithSecrets }> {
    if (account.refreshTokenEnc) {
      const refreshToken = decryptSecret(account.refreshTokenEnc);
      let lastErr: unknown = null;

      for (let attempt = 0; attempt < TOKEN_MAX_TRANSIENT_RETRIES; attempt += 1) {
        try {
          const result = await this.deps.refreshLinkedin(refreshToken);
          const now = this.deps.now();
          const accessTokenExpiresAt = new Date(now.getTime() + result.expiresIn * 1000);
          const refreshTokenExpiresAt = result.refreshTokenExpiresIn
            ? new Date(now.getTime() + result.refreshTokenExpiresIn * 1000)
            : undefined;

          const patch: Parameters<typeof connectedAccountRepository.updateById>[1] = {
            accessTokenEnc: encryptSecret(result.accessToken),
            accessTokenExpiresAt,
            ...(refreshTokenExpiresAt ? { refreshTokenExpiresAt } : {}),
            ...(result.refreshToken ? { refreshTokenEnc: encryptSecret(result.refreshToken) } : {}),
            status: 'active',
            lastRefreshAt: now,
            lastError: null,
            refreshFailureCount: 0,
            tokenVersion: getCurrentTokenVersion(),
            lastReminderLevelSent: null,
          };

          const updated = (await this.deps.repository.updateById(account.id, patch)) ?? account;
          return { accessToken: result.accessToken, account: updated };
        } catch (err) {
          lastErr = err;
          if (err instanceof ProviderTokenError && err.code === 'invalid_grant') {
            await this.markNeedsReconnect(account, err.message);
            throw new AppError(ERROR_CODES.UNAUTHORIZED, err.message, 401);
          }
          if (err instanceof ProviderTokenError && err.code === 'transient' && attempt < TOKEN_MAX_TRANSIENT_RETRIES - 1) {
            await this.deps.sleep(250 * 2 ** attempt);
            continue;
          }
          break;
        }
      }

      const sanitized = sanitizeErrorMessage(
        lastErr instanceof Error ? lastErr.message : 'LinkedIn token refresh failed.',
      );
      const nextFailures = account.refreshFailureCount + 1;
      const nextStatus: ConnectedAccountStatus =
        nextFailures >= TOKEN_MAX_CONSECUTIVE_FAILURES ? 'error' : account.status;
      const updated =
        (await this.deps.repository.updateById(account.id, {
          refreshFailureCount: nextFailures,
          lastError: sanitized,
          status: nextStatus,
        })) ?? account;

      if (nextFailures >= TOKEN_MAX_CONSECUTIVE_FAILURES) {
        await this.deps.notifyAdmin({
          account: updated,
          severity: 'error',
          heading: `LinkedIn token refresh failing (${account.name || account.email})`,
          message: `LinkedIn refresh has failed ${nextFailures} consecutive times. Reconnect in Admin → Connections.`,
          reason: sanitized,
        });
      }
      throw new AppError(ERROR_CODES.UNAUTHORIZED, sanitized, 502);
    }

    // Standard LinkedIn OAuth apps do not receive refresh tokens — evaluate expiry only
    const nowMs = this.deps.now().getTime();
    const expiresMs = account.accessTokenExpiresAt ? Date.parse(account.accessTokenExpiresAt) : NaN;
    if (Number.isNaN(expiresMs) || expiresMs <= nowMs) {
      const reason =
        'LinkedIn access token has expired (standard LinkedIn apps issue 60-day tokens without refresh tokens). Reconnect to continue.';
      await this.markNeedsReconnect(account, reason);
      throw new AppError(ERROR_CODES.UNAUTHORIZED, reason, 401);
    }

    const daysLeft = Math.ceil((expiresMs - nowMs) / 86_400_000);
    const nextStatus: ConnectedAccountStatus =
      daysLeft <= LINKEDIN_EXPIRING_THRESHOLD_DAYS ? 'expiring' : 'active';
    const updated =
      (await this.deps.repository.updateById(account.id, {
        status: nextStatus,
        lastError: null,
      })) ?? account;

    return { accessToken: decryptSecret(account.accessTokenEnc), account: updated };
  }

  /**
   * Executes a provider API call using a valid access token for `accountId`.
   * If the provider returns 401, force-refreshes once and retries `fn`; if it still fails,
   * marks the account as `needs_reconnect` and notifies admin.
   */
  async callWithAccount<T>(
    accountId: string,
    fn: (accessToken: string) => Promise<T>,
  ): Promise<T> {
    const token = await this.getValidAccessToken(accountId);
    try {
      return await fn(token);
    } catch (err) {
      if (!isUnauthorizedProviderError(err)) {
        throw err;
      }

      const account = await this.deps.repository.findByIdWithSecrets(accountId);
      if (!account) {
        throw err;
      }

      // LinkedIn without refresh token cannot recover from a 401 — mark needs_reconnect immediately
      if (account.provider === 'linkedin' && !account.refreshTokenEnc) {
        const reason = sanitizeErrorMessage(
          err instanceof Error ? err.message : 'LinkedIn access token was rejected (401).',
        );
        await this.markNeedsReconnect(account, reason);
        throw new AppError(ERROR_CODES.UNAUTHORIZED, reason, 401);
      }

      let refreshedToken: string;
      try {
        refreshedToken = await this.getValidAccessToken(accountId, { forceRefresh: true });
      } catch (refreshErr) {
        const latest = (await this.deps.repository.findByIdWithSecrets(accountId)) ?? account;
        if (latest.status !== 'needs_reconnect') {
          await this.markNeedsReconnect(
            latest,
            refreshErr instanceof Error ? refreshErr.message : 'Token refresh failed after 401.',
          );
        }
        throw refreshErr;
      }

      try {
        return await fn(refreshedToken);
      } catch (retryErr) {
        if (isUnauthorizedProviderError(retryErr)) {
          const latest = (await this.deps.repository.findByIdWithSecrets(accountId)) ?? account;
          const reason = sanitizeErrorMessage(
            retryErr instanceof Error
              ? retryErr.message
              : 'Provider rejected refreshed access token (401).',
          );
          await this.markNeedsReconnect(latest, reason);
        }
        throw retryErr;
      }
    }
  }

  async markNeedsReconnect(
    account: ConnectedAccountWithSecrets,
    rawReason: string,
  ): Promise<ConnectedAccountWithSecrets> {
    const reason = sanitizeErrorMessage(rawReason);
    const alreadyNeedsReconnect = account.status === 'needs_reconnect';
    const updated =
      (await this.deps.repository.updateById(account.id, {
        status: 'needs_reconnect',
        lastError: reason,
        refreshFailureCount: account.refreshFailureCount + 1,
      })) ?? {
        ...account,
        status: 'needs_reconnect' as const,
        lastError: reason,
      };

    if (!alreadyNeedsReconnect) {
      const providerLabel = account.provider === 'google' ? 'Google (Gmail)' : 'LinkedIn';
      await this.deps.notifyAdmin({
        account: updated,
        severity: 'error',
        heading: `${providerLabel} account needs reconnect: ${account.email || account.name}`,
        message: `${reason} Reconnect this account to restore automated jobs and API access.`,
        reason,
        daysRemaining: 0,
      });
    }

    return updated;
  }

  /**
   * Forces an immediate token refresh for a connected account (used by UI "Refresh now").
   */
  async forceRefreshAccount(accountId: string): Promise<ConnectedAccountDto> {
    await this.getValidAccessToken(accountId, { forceRefresh: true });
    const updated = await this.deps.repository.findByIdWithSecrets(accountId);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
    }
    return toConnectedAccountDto(updated);
  }

  /**
   * Runs a live lightweight API probe against the provider via callWithAccount().
   */
  async testConnection(accountId: string): Promise<{
    ok: true;
    account: ConnectedAccountDto;
    details: string;
  }> {
    const existing = await this.deps.repository.findByIdWithSecrets(accountId);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
    }

    let details = '';
    if (existing.provider === 'google') {
      const profile = await this.callWithAccount(accountId, (token) =>
        this.deps.verifyGoogleProfile(token),
      );
      details = `Verified Gmail profile for ${profile.email} (${profile.messagesTotal.toLocaleString()} messages).`;
      await this.deps.repository.updateById(accountId, {
        email: profile.email,
        lastHealthCheckAt: this.deps.now(),
        lastError: null,
        status: 'active',
        refreshFailureCount: 0,
      });
    } else {
      const profile = await this.callWithAccount(accountId, (token) =>
        this.deps.verifyLinkedinProfile(token),
      );
      const latest = (await this.deps.repository.findByIdWithSecrets(accountId)) ?? existing;
      const daysLeft = latest.accessTokenExpiresAt
        ? Math.ceil((Date.parse(latest.accessTokenExpiresAt) - this.deps.now().getTime()) / 86_400_000)
        : null;
      const status: ConnectedAccountStatus =
        !latest.refreshTokenEnc && daysLeft !== null && daysLeft <= LINKEDIN_EXPIRING_THRESHOLD_DAYS
          ? 'expiring'
          : 'active';

      details = `Verified LinkedIn profile for ${profile.name} (${profile.memberUrn}).`;
      await this.deps.repository.updateById(accountId, {
        name: profile.name || latest.name,
        email: profile.email || latest.email,
        avatar: profile.picture || latest.avatar,
        lastHealthCheckAt: this.deps.now(),
        lastError: null,
        status,
        refreshFailureCount: 0,
      });
    }

    const fresh = await this.deps.repository.findByIdWithSecrets(accountId);
    if (!fresh) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
    }
    return { ok: true, account: toConnectedAccountDto(fresh), details };
  }

  /**
   * Revokes tokens at the upstream OAuth provider (best-effort) and deletes local records.
   */
  async disconnectAccount(accountId: string): Promise<void> {
    const account = await this.deps.repository.findByIdWithSecrets(accountId);
    if (!account) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
    }

    const tokenToRevoke = account.refreshTokenEnc
      ? decryptSecret(account.refreshTokenEnc)
      : account.accessTokenEnc
        ? decryptSecret(account.accessTokenEnc)
        : '';

    if (tokenToRevoke) {
      if (account.provider === 'google') {
        await this.deps.revokeGoogleToken(tokenToRevoke);
      } else {
        await this.deps.revokeLinkedinToken(tokenToRevoke);
      }
    }

    await this.deps.repository.deleteById(accountId);

    // Keep legacy mailbox / LinkedIn metadata tables cleanly synchronized
    if (account.provider === 'linkedin') {
      await linkedinRepository.disconnect().catch(() => undefined);
    } else if (account.provider === 'google' && account.email) {
      const mailboxes = await mailboxRepository.listAccounts().catch(() => []);
      const matching = mailboxes.find(
        (m) => m.email.toLowerCase() === account.email.toLowerCase(),
      );
      if (matching) {
        await mailboxRepository.deleteAccount(matching.id).catch(() => undefined);
      }
    }
  }

  async patchAccountSettings(
    accountId: string,
    patch: ConnectedAccountPatchInput,
  ): Promise<ConnectedAccountDto> {
    const updated = await this.deps.repository.updateById(accountId, {
      ...(typeof patch.alertByEmail === 'boolean' ? { alertByEmail: patch.alertByEmail } : {}),
    });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Connected account not found.', 404);
    }
    return toConnectedAccountDto(updated);
  }

  async getOverview(requestedOrigin?: string | null): Promise<ConnectionsOverviewData> {
    const [accounts, cronHistory] = await Promise.all([
      this.deps.repository.listAll(),
      this.deps.repository.listRecentCronRuns(),
    ]);

    return {
      accounts,
      summary: computeConnectionHealthSummary(accounts),
      cronHistory,
      oauthConfigured: {
        google: isGoogleOAuthConfigured(),
        linkedin: isLinkedinOAuthConfigured(),
      },
      redirectUris: {
        google: resolveOAuthRedirectUri(
          API_ROUTES.ADMIN_CONNECTIONS_OAUTH_GOOGLE_CALLBACK,
          requestedOrigin,
          getEnv().GOOGLE_OAUTH_REDIRECT_URI,
        ),
        linkedin: resolveOAuthRedirectUri(
          API_ROUTES.ADMIN_LINKEDIN_CALLBACK,
          requestedOrigin,
          getEnv().LINKEDIN_REDIRECT_URI,
        ),
      },
    };
  }

  async getAttentionAccounts(): Promise<ConnectedAccountDto[]> {
    const accounts = await this.deps.repository.listAll();
    return accounts.filter((a) => CONNECTION_ALERT_STATUSES.includes(a.status));
  }

  /**
   * Starts Google OAuth 2.0 Authorization Code + PKCE flow with Redis-stored CSRF state.
   */
  async startGoogleOAuth(params: {
    actorEmail: string;
    origin?: string;
    loginHint?: string;
    reconnectAccountId?: string;
    permanentDeleteOptIn?: boolean;
  }): Promise<{ authUrl: string; redirectUri: string }> {
    const { GOOGLE_OAUTH_CLIENT_ID } = getEnv();
    if (!GOOGLE_OAUTH_CLIENT_ID) {
      throw new AppError(
        ERROR_CODES.CONFIG_MISSING,
        'GOOGLE_OAUTH_CLIENT_ID is not configured in server environment variables.',
        503,
      );
    }

    let resolvedLoginHint = params.loginHint;
    if (!resolvedLoginHint && params.reconnectAccountId) {
      const existing = await this.deps.repository.findByIdWithSecrets(params.reconnectAccountId);
      if (existing?.provider === 'google' && existing.email) {
        resolvedLoginHint = existing.email;
      }
    }

    const redirectUri = resolveOAuthRedirectUri(
      API_ROUTES.ADMIN_CONNECTIONS_OAUTH_GOOGLE_CALLBACK,
      params.origin,
      getEnv().GOOGLE_OAUTH_REDIRECT_URI,
    );
    const stateId = generateOAuthStateId();
    const { codeVerifier, codeChallenge, codeChallengeMethod } = generatePkcePair();

    const stateRecord: StoredGoogleOAuthState = {
      provider: 'google',
      actorEmail: params.actorEmail,
      redirectUri,
      codeVerifier,
      reconnectAccountId: params.reconnectAccountId,
      permanentDeleteOptIn: Boolean(params.permanentDeleteOptIn),
      createdAt: this.deps.now().getTime(),
    };

    await this.deps.redis.set(CACHE_KEYS.oauthState('google', stateId), JSON.stringify(stateRecord), {
      ex: TOKEN_OAUTH_STATE_TTL_SECONDS,
    });

    const scopes: string[] = [...GOOGLE_DEFAULT_CONNECTION_SCOPES];
    if (params.permanentDeleteOptIn) {
      scopes.push(GOOGLE_PERMANENT_DELETE_SCOPE);
    }

    const query = new URLSearchParams({
      client_id: GOOGLE_OAUTH_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state: stateId,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallengeMethod,
    });
    if (resolvedLoginHint) {
      query.set('login_hint', resolvedLoginHint);
    }

    return {
      authUrl: `${GOOGLE_OAUTH_ENDPOINTS.AUTH}?${query.toString()}`,
      redirectUri,
    };
  }

  /**
   * Completes Google OAuth 2.0 + PKCE callback, preserves existing refresh token if Google
   * omits it on reconnect, and syncs MailboxAccount metadata.
   */
  async handleGoogleOAuthCallback(
    code: string,
    state: string,
  ): Promise<{ account: ConnectedAccountDto; email: string }> {
    const stateKey = CACHE_KEYS.oauthState('google', state);
    const rawState = await this.deps.redis.get<string | StoredGoogleOAuthState>(stateKey);
    if (!rawState) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Google OAuth state is missing or expired. Please retry connecting.',
        400,
      );
    }
    await this.deps.redis.del(stateKey).catch(() => undefined);

    const parsedState: StoredGoogleOAuthState =
      typeof rawState === 'string'
        ? (JSON.parse(rawState) as StoredGoogleOAuthState)
        : rawState;

    const { GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET } = getEnv();
    if (!GOOGLE_OAUTH_CLIENT_ID || !GOOGLE_OAUTH_CLIENT_SECRET) {
      throw new AppError(
        ERROR_CODES.CONFIG_MISSING,
        'Google OAuth client credentials are not configured.',
        503,
      );
    }

    const tokenRes = await fetch(GOOGLE_OAUTH_ENDPOINTS.TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_OAUTH_CLIENT_ID,
        client_secret: GOOGLE_OAUTH_CLIENT_SECRET,
        redirect_uri: parsedState.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: parsedState.codeVerifier,
      }).toString(),
      cache: 'no-store',
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        sanitizeErrorMessage(
          tokenJson.error_description || tokenJson.error || 'Google OAuth code exchange failed.',
        ),
        400,
      );
    }

    const userRes = await fetch(GOOGLE_OAUTH_ENDPOINTS.USERINFO, {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      cache: 'no-store',
    });
    const userJson = (await userRes.json().catch(() => ({}))) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };

    let gmailTotals = { messagesTotal: 0, threadsTotal: 0 };
    try {
      const gmailProfile = await this.deps.verifyGoogleProfile(tokenJson.access_token);
      gmailTotals = {
        messagesTotal: gmailProfile.messagesTotal,
        threadsTotal: gmailProfile.threadsTotal,
      };
      if (!userJson.email) userJson.email = gmailProfile.email;
    } catch (err) {
      logger.warn('Gmail profile lookup skipped during Google OAuth callback', {
        error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
      });
    }

    const email = (userJson.email || '').toLowerCase();
    const externalId = userJson.sub || email;
    if (!externalId) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Unable to identify Google account from userinfo response.',
        400,
      );
    }

    const scopes = tokenJson.scope
      ? tokenJson.scope.split(/\s+/).filter(Boolean)
      : [...GOOGLE_DEFAULT_CONNECTION_SCOPES];
    const now = this.deps.now();
    const accessTokenExpiresAt = new Date(
      now.getTime() + (typeof tokenJson.expires_in === 'number' ? tokenJson.expires_in : 3599) * 1000,
    );

    const saved = await this.deps.repository.upsertAccount({
      provider: 'google',
      externalId,
      email,
      name: userJson.name || email.split('@')[0] || 'Google Account',
      avatar: userJson.picture || '',
      scopes,
      accessTokenEnc: encryptSecret(tokenJson.access_token),
      refreshTokenEnc: tokenJson.refresh_token ? encryptSecret(tokenJson.refresh_token) : undefined,
      preserveExistingRefreshToken: true,
      accessTokenExpiresAt,
      tokenVersion: getCurrentTokenVersion(),
      status: 'active',
    });

    // Keep Mailboxes account list synced without duplicating plaintext secrets
    if (email) {
      await mailboxRepository
        .upsertConnectedAccount({
          provider: 'gmail',
          email,
          displayName: saved.name,
          avatarUrl: saved.avatar,
          scopes,
          permanentDeleteOptIn:
            parsedState.permanentDeleteOptIn || scopes.includes(GOOGLE_PERMANENT_DELETE_SCOPE),
          connectedAccountId: saved.id,
          messagesTotal: gmailTotals.messagesTotal,
          threadsTotal: gmailTotals.threadsTotal,
        })
        .catch((err) =>
          logger.warn('Failed to mirror Google connection into MailboxAccount', {
            error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
          }),
        );
    }

    return { account: toConnectedAccountDto(saved), email: saved.email };
  }

  /**
   * Starts LinkedIn OAuth 2.0 flow storing CSRF state in Redis.
   */
  async startLinkedinOAuth(params: {
    actorEmail: string;
    origin?: string;
    reconnectAccountId?: string;
  }): Promise<{ authUrl: string; redirectUri: string }> {
    const redirectUri = resolveOAuthRedirectUri(
      API_ROUTES.ADMIN_LINKEDIN_CALLBACK,
      params.origin,
      getEnv().LINKEDIN_REDIRECT_URI,
    );
    const stateId = generateOAuthStateId();
    const stateRecord: StoredLinkedinOAuthState = {
      provider: 'linkedin',
      actorEmail: params.actorEmail,
      redirectUri,
      reconnectAccountId: params.reconnectAccountId,
      createdAt: this.deps.now().getTime(),
    };

    await this.deps.redis.set(
      CACHE_KEYS.oauthState('linkedin', stateId),
      JSON.stringify(stateRecord),
      { ex: TOKEN_OAUTH_STATE_TTL_SECONDS },
    );

    const authUrl = buildLinkedinAuthUrl(stateId, redirectUri);
    return { authUrl, redirectUri };
  }

  /**
   * Completes LinkedIn OAuth 2.0 callback, stores access token + optional partner refresh token
   * in ConnectedAccount, resets failure/reminder counters, and mirrors metadata to LinkedinConnection.
   */
  async handleLinkedinOAuthCallback(
    code: string,
    state: string,
  ): Promise<{
    account: ConnectedAccountDto;
    actorEmail: string;
    memberName: string;
    expiresAt: string;
  }> {
    let redirectUri = '';
    let actorEmail = getEnv().ADMIN_EMAIL || 'admin@abhishekgarg.dev';

    const stateKey = CACHE_KEYS.oauthState('linkedin', state);
    const rawState = await this.deps.redis.get<string | StoredLinkedinOAuthState>(stateKey);
    if (rawState) {
      await this.deps.redis.del(stateKey).catch(() => undefined);
      const parsed: StoredLinkedinOAuthState =
        typeof rawState === 'string'
          ? (JSON.parse(rawState) as StoredLinkedinOAuthState)
          : rawState;
      redirectUri = parsed.redirectUri;
      actorEmail = parsed.actorEmail || actorEmail;
    } else {
      // Backward compatibility if state was signed via legacy HMAC helper
      const legacy = verifyOAuthState(state);
      redirectUri = legacy.redirectUri;
      actorEmail = legacy.email || actorEmail;
    }

    const tokenRes = await exchangeLinkedinAuthCode(code, redirectUri);
    const profile = await this.deps.verifyLinkedinProfile(tokenRes.accessToken);

    const now = this.deps.now();
    const accessTokenExpiresAt = new Date(now.getTime() + tokenRes.expiresIn * 1000);
    const refreshTokenExpiresAt = tokenRes.refreshTokenExpiresIn
      ? new Date(now.getTime() + tokenRes.refreshTokenExpiresIn * 1000)
      : null;

    const accessTokenEnc = encryptSecret(tokenRes.accessToken);
    const refreshTokenEnc = tokenRes.refreshToken ? encryptSecret(tokenRes.refreshToken) : null;

    const saved = await this.deps.repository.upsertAccount({
      provider: 'linkedin',
      externalId: profile.memberUrn,
      email: profile.email || '',
      name: profile.name,
      avatar: profile.picture,
      scopes: tokenRes.scopes.length > 0 ? tokenRes.scopes : [...LINKEDIN_OAUTH_SCOPES],
      accessTokenEnc,
      refreshTokenEnc,
      preserveExistingRefreshToken: false,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      tokenVersion: getCurrentTokenVersion(),
      status: 'active',
    });

    // Mirror public profile & settings metadata into LinkedinConnectionModel for LinkedIn Studio
    await linkedinRepository
      .saveConnection({
        memberUrn: profile.memberUrn,
        memberName: profile.name,
        memberHeadline: profileSample.headline,
        memberAvatarUrl: profile.picture,
        encryptedAccessToken: accessTokenEnc,
        scopes: saved.scopes,
        connectedAt: now,
        expiresAt: accessTokenExpiresAt,
      })
      .catch((err) =>
        logger.warn('Failed to mirror LinkedIn metadata into LinkedinConnection', {
          error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
        }),
      );

    // Re-queue any blocked posts still within their grace window so they publish on the next daily run
    void import('@/services/linkedinScheduler.service')
      .then(({ linkedinSchedulerService }) =>
        linkedinSchedulerService.requeueBlockedPostsOnReconnect(),
      )
      .catch((err) =>
        logger.warn('Failed to requeue blocked LinkedIn posts after reconnect', {
          error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
        }),
      );

    return {
      account: toConnectedAccountDto(saved),
      actorEmail,
      memberName: profile.name,
      expiresAt: accessTokenExpiresAt.toISOString(),
    };
  }
}

export const tokenService = new TokenService();
