import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { resetEnvCache } from '@/config/env';
import {
  decryptSecret,
  decryptSecretWithKey,
  encryptSecret,
  encryptSecretWithKey,
  generatePkcePair,
  sanitizeErrorMessage,
} from '@/lib/crypto';
import { getRedis } from '@/lib/redis';
import { connectedAccountRepository } from '@/repositories/connected-account.repository';
import {
  ProviderTokenError,
  resolveOAuthRedirectUri,
  TokenService,
  type TokenAlertPayload,
} from '@/services/token.service';
import {
  resolveLinkedinReminderLevel,
  shouldSendLinkedinReminder,
  TokenHealthService,
} from '@/services/tokenHealth.service';

describe('Connected Accounts & Token Manager', () => {
  beforeEach(() => {
    process.env.MONGODB_URI = '';
    process.env.UPSTASH_REDIS_REST_URL = '';
    process.env.UPSTASH_REDIS_REST_TOKEN = '';
    process.env.ENCRYPTION_KEY = 'test-primary-encryption-key-v1';
    process.env.ENCRYPTION_KEY_PREVIOUS = '';
    process.env.ENCRYPTION_KEY_VERSION = '1';
    resetEnvCache();
    connectedAccountRepository.__resetMemoryStoreForTests();
  });

  it('refreshes near-expiry Google token (<5m remaining) and reuses fresh token (>5m)', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    let refreshCalls = 0;

    const svc = new TokenService({
      now: () => now,
      sleep: async () => undefined,
      refreshGoogle: async () => {
        refreshCalls += 1;
        return { accessToken: 'fresh-google-access-token', expiresIn: 3600 };
      },
      notifyAdmin: async () => undefined,
    });

    // Account expiring in 2 minutes (inside the 5-minute buffer)
    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: 'google-sub-1',
      email: 'abhishek@example.com',
      name: 'Abhishek',
      avatar: '',
      scopes: ['https://www.googleapis.com/auth/gmail.modify'],
      accessTokenEnc: encryptSecret('expiring-token'),
      refreshTokenEnc: encryptSecret('valid-refresh-token'),
      accessTokenExpiresAt: new Date(now.getTime() + 2 * 60 * 1000),
      tokenVersion: 1,
    });

    const token1 = await svc.getValidAccessToken(acc.id);
    assert.equal(token1, 'fresh-google-access-token');
    assert.equal(refreshCalls, 1);

    // Subsequent call sees >5m remaining and returns stored token without hitting provider
    const token2 = await svc.getValidAccessToken(acc.id);
    assert.equal(token2, 'fresh-google-access-token');
    assert.equal(refreshCalls, 1);
  });

  it('concurrent getValidAccessToken calls acquire Redis lock and refresh exactly once', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    let refreshCalls = 0;

    const svc = new TokenService({
      redis: getRedis(),
      now: () => now,
      sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 15))),
      refreshGoogle: async () => {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 60));
        return { accessToken: 'concurrent-fresh-token', expiresIn: 3600 };
      },
      notifyAdmin: async () => undefined,
    });

    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: 'google-sub-lock',
      email: 'lock@example.com',
      name: 'Lock Test',
      avatar: '',
      scopes: ['openid'],
      accessTokenEnc: encryptSecret('stale-token'),
      refreshTokenEnc: encryptSecret('lock-refresh-token'),
      accessTokenExpiresAt: new Date(now.getTime() + 30 * 1000),
      tokenVersion: 1,
    });

    const results = await Promise.all([
      svc.getValidAccessToken(acc.id),
      svc.getValidAccessToken(acc.id),
      svc.getValidAccessToken(acc.id),
      svc.getValidAccessToken(acc.id),
      svc.getValidAccessToken(acc.id),
    ]);

    assert.equal(refreshCalls, 1);
    assert.deepEqual(results, [
      'concurrent-fresh-token',
      'concurrent-fresh-token',
      'concurrent-fresh-token',
      'concurrent-fresh-token',
      'concurrent-fresh-token',
    ]);
  });

  it('marks account needs_reconnect immediately on invalid_grant without retrying and alerts admin', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    let refreshCalls = 0;
    const alerts: TokenAlertPayload[] = [];

    const svc = new TokenService({
      now: () => now,
      sleep: async () => undefined,
      refreshGoogle: async () => {
        refreshCalls += 1;
        throw new ProviderTokenError(
          'invalid_grant',
          'Token has been expired or revoked. access_token=ya29.secret_should_redact',
          401,
        );
      },
      notifyAdmin: async (payload) => {
        alerts.push(payload);
      },
    });

    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: 'google-sub-revoked',
      email: 'revoked@example.com',
      name: 'Revoked User',
      avatar: '',
      scopes: ['openid'],
      accessTokenEnc: encryptSecret('old-token'),
      refreshTokenEnc: encryptSecret('revoked-refresh-token'),
      accessTokenExpiresAt: new Date(now.getTime() - 10_000),
      tokenVersion: 1,
    });

    await assert.rejects(() => svc.getValidAccessToken(acc.id), /revoked/i);
    assert.equal(refreshCalls, 1, 'invalid_grant must NEVER be retried');

    const updated = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.equal(updated?.status, 'needs_reconnect');
    assert.ok(updated?.lastError && !updated.lastError.includes('ya29.secret_should_redact'));
    assert.equal(alerts.length, 1);
  });

  it('callWithAccount retries once after force-refreshing on 401, and marks needs_reconnect if retry fails', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    let refreshCalls = 0;
    const alerts: TokenAlertPayload[] = [];

    const svc = new TokenService({
      now: () => now,
      sleep: async () => undefined,
      refreshGoogle: async () => {
        refreshCalls += 1;
        return { accessToken: `refreshed-token-${refreshCalls}`, expiresIn: 3600 };
      },
      notifyAdmin: async (payload) => {
        alerts.push(payload);
      },
    });

    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: 'google-sub-401',
      email: 'retry401@example.com',
      name: 'Retry 401',
      avatar: '',
      scopes: ['openid'],
      accessTokenEnc: encryptSecret('initial-token'),
      refreshTokenEnc: encryptSecret('good-refresh-token'),
      accessTokenExpiresAt: new Date(now.getTime() + 45 * 60 * 1000),
      tokenVersion: 1,
    });

    // Scenario A: first provider call fails with 401, second call succeeds with refreshed token
    const usedTokens: string[] = [];
    const okResult = await svc.callWithAccount(acc.id, async (token) => {
      usedTokens.push(token);
      if (token === 'initial-token') {
        const err = Object.assign(new Error('Invalid Credentials'), { status: 401 });
        throw err;
      }
      return 'gmail-ok';
    });

    assert.equal(okResult, 'gmail-ok');
    assert.deepEqual(usedTokens, ['initial-token', 'refreshed-token-1']);
    assert.equal(refreshCalls, 1);

    // Scenario B: even after force-refresh, provider still responds 401 -> needs_reconnect
    await assert.rejects(
      () =>
        svc.callWithAccount(acc.id, async () => {
          throw Object.assign(new Error('Still unauthorized'), { statusCode: 401 });
        }),
      /Still unauthorized/,
    );

    const afterFailure = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.equal(afterFailure?.status, 'needs_reconnect');
    assert.equal(alerts.length, 1);
  });

  it('saves rotated Google refresh_token when returned during refresh', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    const svc = new TokenService({
      now: () => now,
      sleep: async () => undefined,
      refreshGoogle: async () => ({
        accessToken: 'new-access-after-rotation',
        expiresIn: 3600,
        refreshToken: 'rotated-refresh-token-v2',
      }),
      notifyAdmin: async () => undefined,
    });

    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: 'google-sub-rotate',
      email: 'rotate@example.com',
      name: 'Rotate Test',
      avatar: '',
      scopes: ['openid'],
      accessTokenEnc: encryptSecret('old-access'),
      refreshTokenEnc: encryptSecret('initial-refresh-token-v1'),
      accessTokenExpiresAt: new Date(now.getTime() - 1000),
      tokenVersion: 1,
    });

    const token = await svc.getValidAccessToken(acc.id);
    assert.equal(token, 'new-access-after-rotation');

    const stored = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.ok(stored?.refreshTokenEnc);
    assert.equal(decryptSecret(stored.refreshTokenEnc), 'rotated-refresh-token-v2');
  });

  it('sends deduplicated LinkedIn reminders at 14, 7, 3, 1, and 0 days without duplicates', async () => {
    // Pure threshold checks
    assert.equal(resolveLinkedinReminderLevel(20), null);
    assert.equal(resolveLinkedinReminderLevel(14), 14);
    assert.equal(resolveLinkedinReminderLevel(10), 14);
    assert.equal(resolveLinkedinReminderLevel(7), 7);
    assert.equal(resolveLinkedinReminderLevel(3), 3);
    assert.equal(resolveLinkedinReminderLevel(1), 1);
    assert.equal(resolveLinkedinReminderLevel(0), 0);
    assert.equal(shouldSendLinkedinReminder(null, 14), true);
    assert.equal(shouldSendLinkedinReminder(14, 14), false);
    assert.equal(shouldSendLinkedinReminder(14, 7), true);

    const expiryDate = new Date('2026-07-01T00:00:00.000Z');
    let currentNow = new Date('2026-06-18T00:00:00.000Z'); // 13 days left
    const sentReminders: Array<{ level: number | null; heading: string }> = [];

    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'linkedin',
      externalId: 'urn:li:person:abc123',
      email: 'abhishek@linkedin.test',
      name: 'Abhishek Garg',
      avatar: '',
      scopes: ['openid', 'profile', 'w_member_social'],
      accessTokenEnc: encryptSecret('linkedin-60d-token'),
      refreshTokenEnc: null,
      accessTokenExpiresAt: expiryDate,
      tokenVersion: 1,
    });

    const healthSvc = new TokenHealthService({
      now: () => currentNow,
      notifyAdmin: async (payload) => {
        sentReminders.push({
          level: payload.daysRemaining ?? null,
          heading: payload.heading,
        });
      },
    });

    // Day 13 remaining -> triggers 14-day reminder
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 1);
    let stored = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.equal(stored?.status, 'expiring');
    assert.equal(stored?.lastReminderLevelSent, 14);

    // Day 12 remaining -> same threshold (14) -> NO duplicate reminder
    currentNow = new Date('2026-06-19T00:00:00.000Z');
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 1);

    // Day 7 remaining -> triggers 7-day reminder
    currentNow = new Date('2026-06-24T00:00:00.000Z');
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 2);
    stored = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.equal(stored?.lastReminderLevelSent, 7);

    // Day 3 remaining -> triggers 3-day reminder
    currentNow = new Date('2026-06-28T00:00:00.000Z');
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 3);

    // Day 1 remaining -> triggers 1-day reminder
    currentNow = new Date('2026-06-30T00:00:00.000Z');
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 4);

    // Day 0 (expired) -> triggers expiry-day reminder & marks needs_reconnect
    currentNow = new Date('2026-07-01T01:00:00.000Z');
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 5);
    stored = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.equal(stored?.status, 'needs_reconnect');
    assert.equal(stored?.lastReminderLevelSent, 0);

    // Next day after expiry -> NO duplicate 0-day reminder
    currentNow = new Date('2026-07-02T01:00:00.000Z');
    await healthSvc.runDailyTokenHealthCheck();
    assert.equal(sentReminders.length, 5);
  });

  it('sets status error and alerts admin after 3 consecutive transient refresh failures', async () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    let attempts = 0;
    const alerts: TokenAlertPayload[] = [];

    const svc = new TokenService({
      now: () => now,
      sleep: async () => undefined,
      refreshGoogle: async () => {
        attempts += 1;
        throw new ProviderTokenError('transient', 'Google 503 Service Unavailable', 503);
      },
      notifyAdmin: async (payload) => {
        alerts.push(payload);
      },
    });

    const acc = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: 'google-sub-transient',
      email: 'transient@example.com',
      name: 'Transient Test',
      avatar: '',
      scopes: ['openid'],
      accessTokenEnc: encryptSecret('expired-tok'),
      refreshTokenEnc: encryptSecret('rt-1'),
      accessTokenExpiresAt: new Date(now.getTime() - 10_000),
      tokenVersion: 1,
    });

    // Fail 1 (retries 3x internally -> refreshFailureCount = 1)
    await assert.rejects(() => svc.getValidAccessToken(acc.id));
    assert.equal(attempts, 3);
    assert.equal(alerts.length, 0);

    // Fail 2 (refreshFailureCount = 2)
    await assert.rejects(() => svc.getValidAccessToken(acc.id));
    assert.equal(alerts.length, 0);

    // Fail 3 (refreshFailureCount = 3 -> status = 'error' + alert)
    await assert.rejects(() => svc.getValidAccessToken(acc.id));
    const finalAcc = await connectedAccountRepository.findByIdWithSecrets(acc.id);
    assert.equal(finalAcc?.status, 'error');
    assert.equal(finalAcc?.refreshFailureCount, 3);
    assert.equal(alerts.length, 1);
  });

  it('supports zero-downtime ENCRYPTION_KEY rotation fallback, PKCE generation, and token redaction', () => {
    const oldCipher = encryptSecretWithKey('super-secret-oauth-token', 'old-key-v1');

    process.env.ENCRYPTION_KEY = 'new-key-v2';
    process.env.ENCRYPTION_KEY_PREVIOUS = 'old-key-v1';
    process.env.ENCRYPTION_KEY_VERSION = '2';
    resetEnvCache();

    // Decryption transparently falls back to ENCRYPTION_KEY_PREVIOUS
    assert.equal(decryptSecret(oldCipher), 'super-secret-oauth-token');

    // Re-encrypting with new key decrypts cleanly with new key
    const reencrypted = encryptSecret('super-secret-oauth-token');
    assert.equal(decryptSecretWithKey(reencrypted, 'new-key-v2'), 'super-secret-oauth-token');

    // PKCE pair sanity
    const pkce = generatePkcePair();
    assert.equal(pkce.codeChallengeMethod, 'S256');
    assert.ok(pkce.codeVerifier.length >= 40);
    assert.ok(pkce.codeChallenge.length >= 40);
    assert.notEqual(pkce.codeVerifier, pkce.codeChallenge);

    // Error sanitizer redacts tokens
    const safe = sanitizeErrorMessage(
      'Upstream failed with Bearer abc123.xyz and refresh_token=1//0gSecretTokenValue',
    );
    assert.ok(!safe.includes('abc123.xyz'));
    assert.ok(!safe.includes('1//0gSecretTokenValue'));
  });

  it('resolves OAuth redirect URIs across local overrides and remote HTTPS origins', () => {
    const callbackPath = '/api/admin/connections/oauth/google/callback';
    assert.equal(
      resolveOAuthRedirectUri(
        callbackPath,
        'http://localhost:3000',
        '"http://localhost:3000/api/admin/connections/oauth/google/callback"',
      ),
      'http://localhost:3000/api/admin/connections/oauth/google/callback',
    );
    assert.equal(
      resolveOAuthRedirectUri(
        callbackPath,
        'https://portfolio.example.com',
        'http://localhost:3000/api/admin/connections/oauth/google/callback',
      ),
      'https://portfolio.example.com/api/admin/connections/oauth/google/callback',
    );
  });
});
