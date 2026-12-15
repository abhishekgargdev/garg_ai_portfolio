import { getEnv, getPublicSiteUrl } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import {
  MAILBOX_CRON_TIME_BUDGET_MS,
  MAILBOX_PREVIEW_LIMIT,
  MAILBOX_UNDO_WINDOW_DAYS,
} from '@/constants/mailboxes';
import { ADMIN_ROUTES } from '@/constants/routes';
import { encryptSecret, getCurrentTokenVersion } from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import {
  buildGmailQueryFromRule,
  buildUnifiedInboxGmailQuery,
  describeCleanupRule,
  filterMessagesBySafetyGuards,
  gmailMailProvider,
  MailboxAuthError,
  type MailProvider,
} from '@/lib/mailboxes';
import { getRedis } from '@/lib/redis';
import { connectedAccountRepository } from '@/repositories/connected-account.repository';
import {
  mailboxRepository,
  type MailboxAccountWithSecret,
} from '@/repositories/mailbox.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import { resolveOwnerNotificationRecipients } from '@/services/contact.service';
import { systemSettingsService } from '@/services/system-settings.service';
import { tokenService } from '@/services/token.service';
import type {
  CleanupRuleCreateInput,
  CleanupRulePatchInput,
  CleanupRuleRecord,
  CleanupRuleTestResult,
  CleanupRunFilterInput,
  CleanupRunRecord,
  MailboxAccountPatchInput,
  MailboxAccountRecord,
  MailboxAutomationSettings,
  MailboxAutomationSettingsPatchInput,
  MailboxBulkActionInput,
  MailboxConnectInput,
  MailboxesOverviewData,
  MailboxMessageDetail,
  MailboxMessageSummary,
  MailboxMessagesQueryInput,
  UnifiedInboxResponseData,
} from '@/types/mailboxes';

export type MailboxTokenMap = Record<string, string>;

export interface MailboxServiceDeps {
  provider?: MailProvider;
  refreshTokenFn?: (refreshToken: string) => Promise<{ accessToken: string; expiresIn: number }>;
  now?: () => Date;
}

/**
 * Extracts per-account OAuth access tokens passed from the browser via
 * `X-Mailbox-Tokens` JSON header or single `Authorization: Bearer <token>`.
 */
export function extractMailboxTokenMap(headers: Headers): MailboxTokenMap {
  const map: MailboxTokenMap = {};
  const multi = headers.get('x-mailbox-tokens');
  if (multi) {
    try {
      const parsed = JSON.parse(multi) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [email, token] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof token === 'string' && token.trim().length > 10) {
            map[email.trim().toLowerCase()] = token.trim();
          }
        }
      }
    } catch {
      // Ignore malformed multi-token header
    }
  }

  const authHeader = headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 10) {
      map.__bearer__ = bearer;
    }
  }

  return map;
}

function getProviderForAccount(
  account: Pick<MailboxAccountRecord, 'provider'>,
  override?: MailProvider,
): MailProvider {
  if (override) return override;
  if (account.provider === 'gmail') return gmailMailProvider;
  throw new AppError(
    ERROR_CODES.VALIDATION_ERROR,
    `Mailbox provider "${account.provider}" is not implemented yet.`,
    501,
  );
}

async function handleAccountAuthFailure(
  account: MailboxAccountWithSecret,
  err: MailboxAuthError,
): Promise<void> {
  const nextStatus = err.code === 'invalid_grant' ? 'needs_reconnect' : 'token_revoked';
  await mailboxRepository.updateAccountStatus(account.id, nextStatus, err.message);
  await notificationRepository
    .create({
      type: 'security',
      severity: 'warning',
      title: `Gmail account needs reconnect: ${account.email}`,
      message: `${err.message} Open Mailboxes to reconnect this account.`,
      href: ADMIN_ROUTES.MAILBOXES,
    })
    .catch((notifyErr) => logger.warn('Failed to create mailbox auth notification', { error: notifyErr }));
}

async function findOrLinkConnectedGoogleAccount(
  account: MailboxAccountWithSecret,
): Promise<string | null> {
  if (account.connectedAccountId) {
    const found = await connectedAccountRepository.findByIdWithSecrets(account.connectedAccountId);
    if (found) return found.id;
  }

  const byEmail = await connectedAccountRepository.findByProviderAndEmail('google', account.email);
  if (byEmail) {
    if (account.connectedAccountId !== byEmail.id) {
      await mailboxRepository.linkConnectedAccount(account.id, byEmail.id).catch(() => undefined);
    }
    return byEmail.id;
  }

  // Seamless migration for legacy mailbox rows holding an encrypted refresh token
  if (account.encryptedRefreshToken) {
    const migrated = await connectedAccountRepository.upsertAccount({
      provider: 'google',
      externalId: account.email.toLowerCase(),
      email: account.email.toLowerCase(),
      name: account.displayName || account.email,
      avatar: account.avatarUrl || '',
      scopes: account.scopes,
      accessTokenEnc: encryptSecret(''),
      refreshTokenEnc: account.encryptedRefreshToken,
      preserveExistingRefreshToken: true,
      accessTokenExpiresAt: new Date(0),
      tokenVersion: getCurrentTokenVersion(),
      status: 'active',
    });
    return migrated.id;
  }

  return null;
}

/**
 * Executes a Gmail provider operation using central `tokenService.callWithAccount()`
 * (automatic 5-minute proactive refresh, Redis refresh lock, and retry-on-401).
 */
async function runWithMailboxToken<T>(
  account: MailboxAccountWithSecret,
  tokenMap: MailboxTokenMap,
  totalActiveAccounts: number,
  fn: (accessToken: string) => Promise<T>,
  deps?: MailboxServiceDeps,
): Promise<T> {
  const connectedAccountId = await findOrLinkConnectedGoogleAccount(account);
  if (connectedAccountId && !deps?.refreshTokenFn) {
    try {
      return await tokenService.callWithAccount(connectedAccountId, fn);
    } catch (err) {
      if (err instanceof AppError && err.statusCode === 401) {
        const authErr = new MailboxAuthError('invalid_grant', err.message, 401);
        await mailboxRepository.updateAccountStatus(account.id, 'needs_reconnect', authErr.message);
        throw authErr;
      }
      throw err;
    }
  }

  // Fallback for active browser session token or isolated unit-test dependency injection
  const byEmail = tokenMap[account.email.toLowerCase()];
  if (byEmail) return fn(byEmail);

  if (totalActiveAccounts === 1 && tokenMap.__bearer__) {
    return fn(tokenMap.__bearer__);
  }

  if (deps?.refreshTokenFn && account.encryptedRefreshToken) {
    const { decryptSecret } = await import('@/lib/crypto');
    const refreshed = await deps.refreshTokenFn(decryptSecret(account.encryptedRefreshToken));
    return fn(refreshed.accessToken);
  }

  throw new MailboxAuthError(
    'missing_token',
    `Connection token missing for ${account.email}. Reconnect this account in Admin → Connections.`,
    401,
  );
}

export const mailboxService = {
  async getOverview(): Promise<MailboxesOverviewData> {
    const [accounts, rules, settings, recentRuns] = await Promise.all([
      mailboxRepository.listAccounts(),
      mailboxRepository.listRules(),
      mailboxRepository.getSettings(),
      mailboxRepository.listRuns({
        accountId: '',
        ruleId: '',
        dryRun: 'all',
        hasErrors: false,
        limit: 100,
      }),
    ]);

    return {
      accounts,
      rules,
      settings,
      recentRunsCount: recentRuns.length,
    };
  },

  async connectAccount(
    input: MailboxConnectInput,
    tokenMap: MailboxTokenMap,
    deps?: MailboxServiceDeps,
  ): Promise<MailboxAccountRecord> {
    const accessToken = input.accessToken || tokenMap[input.email.toLowerCase()] || tokenMap.__bearer__;
    let messagesTotal = 0;
    let threadsTotal = 0;
    let resolvedEmail = input.email.toLowerCase();

    if (accessToken && input.provider === 'gmail') {
      const provider = getProviderForAccount({ provider: 'gmail' }, deps?.provider);
      try {
        const profile = await provider.getProfile(accessToken);
        resolvedEmail = profile.email || resolvedEmail;
        messagesTotal = profile.messagesTotal;
        threadsTotal = profile.threadsTotal;
      } catch (err) {
        if (err instanceof MailboxAuthError) {
          throw new AppError(ERROR_CODES.UNAUTHORIZED, err.message, 401);
        }
        logger.warn('Gmail profile lookup failed during connect; storing basic account info', {
          email: resolvedEmail,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    let connectedAccountId: string | null = null;
    if (accessToken || input.refreshToken) {
      const synced = await connectedAccountRepository.upsertAccount({
        provider: 'google',
        externalId: resolvedEmail,
        email: resolvedEmail,
        name: input.displayName || resolvedEmail.split('@')[0] || 'Gmail Account',
        avatar: input.avatarUrl || '',
        scopes: input.scopes,
        accessTokenEnc: encryptSecret(accessToken || ''),
        refreshTokenEnc: input.refreshToken ? encryptSecret(input.refreshToken) : undefined,
        preserveExistingRefreshToken: true,
        accessTokenExpiresAt: accessToken ? new Date(Date.now() + 55 * 60 * 1000) : new Date(0),
        tokenVersion: getCurrentTokenVersion(),
        status: 'active',
      });
      connectedAccountId = synced.id;
    }

    return mailboxRepository.upsertConnectedAccount({
      ...input,
      email: resolvedEmail,
      connectedAccountId,
      messagesTotal,
      threadsTotal,
    });
  },

  async patchAccount(
    id: string,
    patch: MailboxAccountPatchInput,
  ): Promise<MailboxAccountRecord> {
    const updated = await mailboxRepository.patchAccount(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Mailbox account not found.', 404);
    }
    return updated;
  },

  async disconnectAccount(id: string): Promise<void> {
    const existing = await mailboxRepository.findAccountWithSecretById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Mailbox account not found.', 404);
    }
    const connectedId =
      existing.connectedAccountId ||
      (await connectedAccountRepository.findByProviderAndEmail('google', existing.email))?.id;
    if (connectedId) {
      await tokenService.disconnectAccount(connectedId).catch(() => undefined);
    }
    await mailboxRepository.deleteAccount(id);
  },

  /**
   * Refreshes live Gmail profile stats (`messagesTotal`, `threadsTotal`) and heals status
   * for one or all connected mailbox accounts immediately.
   */
  async refreshAccounts(
    tokenMap: MailboxTokenMap,
    options?: { accountId?: string; deps?: MailboxServiceDeps },
  ): Promise<{
    accounts: MailboxAccountRecord[];
    refreshedCount: number;
    errors: Array<{ accountId: string; email: string; message: string }>;
  }> {
    const nowFn = options?.deps?.now ?? (() => new Date());
    const allAccounts = await mailboxRepository.listAccountsWithSecrets();
    const targets = options?.accountId
      ? allAccounts.filter((a) => a.id === options.accountId)
      : allAccounts;

    if (options?.accountId && targets.length === 0) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Mailbox account not found.', 404);
    }

    let refreshedCount = 0;
    const errors: Array<{ accountId: string; email: string; message: string }> = [];

    await Promise.all(
      targets.map(async (account) => {
        try {
          const provider = getProviderForAccount(account, options?.deps?.provider);
          const profile = await runWithMailboxToken(
            account,
            tokenMap,
            targets.length,
            (accessToken) => provider.getProfile(accessToken),
            options?.deps,
          );
          await mailboxRepository.updateAccountStatus(account.id, 'connected', null, {
            messagesTotal: profile.messagesTotal,
            threadsTotal: profile.threadsTotal,
            lastSyncAt: nowFn(),
          });
          refreshedCount += 1;
        } catch (err) {
          if (err instanceof MailboxAuthError) {
            await handleAccountAuthFailure(account, err);
          }
          errors.push({
            accountId: account.id,
            email: account.email,
            message: err instanceof Error ? err.message : 'Unable to refresh account profile',
          });
        }
      }),
    );

    const accounts = await mailboxRepository.listAccounts();
    return { accounts, refreshedCount, errors };
  },

  async listUnifiedMessages(
    query: MailboxMessagesQueryInput,
    tokenMap: MailboxTokenMap,
    deps?: MailboxServiceDeps,
  ): Promise<UnifiedInboxResponseData> {
    const allAccounts = await mailboxRepository.listAccountsWithSecrets();
    const requestedIds = query.accountIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const targetAccounts =
      requestedIds.length > 0
        ? allAccounts.filter((a) => requestedIds.includes(a.id))
        : allAccounts;

    if (targetAccounts.length === 0) {
      return {
        messages: [],
        nextPageTokens: {},
        hasMore: false,
        accountErrors: [],
      };
    }

    let pageTokenMap: Record<string, string | null> = {};
    if (query.pageTokens) {
      try {
        pageTokenMap = JSON.parse(query.pageTokens) as Record<string, string | null>;
      } catch {
        pageTokenMap = {};
      }
    }

    const gmailQuery = buildUnifiedInboxGmailQuery(query);
    const perAccountLimit = Math.max(
      5,
      Math.ceil(query.limit / Math.max(1, targetAccounts.length)),
    );

    const nextPageTokens: Record<string, string | null> = {};
    const accountErrors: UnifiedInboxResponseData['accountErrors'] = [];
    const allMessages: MailboxMessageSummary[] = [];

    await Promise.all(
      targetAccounts.map(async (account) => {
        try {
          const provider = getProviderForAccount(account, deps?.provider);
          const pageToken = pageTokenMap[account.id] ?? null;

          await runWithMailboxToken(
            account,
            tokenMap,
            targetAccounts.length,
            async (accessToken) => {
              const listRes = await provider.listMessages({
                accessToken,
                query: gmailQuery,
                maxResults: perAccountLimit,
                pageToken,
              });
              nextPageTokens[account.id] = listRes.nextPageToken;

              if (listRes.messageIds.length > 0) {
                const hydrated = await provider.batchGetMessages(
                  {
                    accountId: account.id,
                    email: account.email,
                    colorTag: account.colorTag,
                    accessToken,
                  },
                  listRes.messageIds.map((m) => m.id),
                );
                allMessages.push(...hydrated);
              }
            },
            deps,
          );

          await mailboxRepository.updateAccountStatus(account.id, 'connected', null, {
            lastSyncAt: new Date(),
          });
        } catch (err) {
          if (err instanceof MailboxAuthError) {
            if (err.code === 'invalid_grant' || err.code === 'token_revoked') {
              await handleAccountAuthFailure(account, err);
            }
            accountErrors.push({
              accountId: account.id,
              email: account.email,
              code: err.code,
              message: err.message,
            });
            return;
          }
          const msg = err instanceof Error ? err.message : 'Unable to sync mailbox';
          await mailboxRepository.updateAccountStatus(account.id, 'error', msg);
          accountErrors.push({
            accountId: account.id,
            email: account.email,
            code: 'SYNC_ERROR',
            message: msg,
          });
        }
      }),
    );

    allMessages.sort((a, b) => b.internalDateMs - a.internalDateMs);

    return {
      messages: allMessages,
      nextPageTokens,
      hasMore: Object.values(nextPageTokens).some((t) => Boolean(t)),
      accountErrors,
    };
  },

  async getMessageDetail(
    accountId: string,
    messageId: string,
    tokenMap: MailboxTokenMap,
    deps?: MailboxServiceDeps,
  ): Promise<MailboxMessageDetail> {
    const account = await mailboxRepository.findAccountWithSecretById(accountId);
    if (!account) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Mailbox account not found.', 404);
    }

    const provider = getProviderForAccount(account, deps?.provider);
    try {
      return await runWithMailboxToken(
        account,
        tokenMap,
        1,
        (accessToken) =>
          provider.getMessageDetail(
            {
              accountId: account.id,
              email: account.email,
              colorTag: account.colorTag,
              accessToken,
            },
            messageId,
          ),
        deps,
      );
    } catch (err) {
      if (err instanceof MailboxAuthError) {
        await handleAccountAuthFailure(account, err);
        throw new AppError(ERROR_CODES.UNAUTHORIZED, err.message, 401);
      }
      throw err;
    }
  },

  async applyBulkAction(
    input: MailboxBulkActionInput,
    tokenMap: MailboxTokenMap,
    deps?: MailboxServiceDeps,
  ): Promise<{ affected: number; errors: string[] }> {
    const grouped = new Map<string, string[]>();
    for (const item of input.items) {
      const list = grouped.get(item.accountId) ?? [];
      list.push(item.messageId);
      grouped.set(item.accountId, list);
    }

    let affected = 0;
    const errors: string[] = [];
    const totalAccounts = grouped.size;

    for (const [accountId, messageIds] of grouped.entries()) {
      const account = await mailboxRepository.findAccountWithSecretById(accountId);
      if (!account) {
        errors.push(`Account ${accountId} not found`);
        continue;
      }

      try {
        const provider = getProviderForAccount(account, deps?.provider);

        await runWithMailboxToken(
          account,
          tokenMap,
          totalAccounts,
          async (accessToken) => {
            switch (input.action) {
              case 'trash':
                await provider.trashMessages(accessToken, messageIds);
                break;
              case 'archive':
                await provider.modifyLabels(accessToken, messageIds, [], ['INBOX']);
                break;
              case 'mark_read':
                await provider.modifyLabels(accessToken, messageIds, [], ['UNREAD']);
                break;
              case 'mark_unread':
                await provider.modifyLabels(accessToken, messageIds, ['UNREAD'], []);
                break;
              case 'add_label': {
                if (!input.labelName || !input.labelName.trim()) {
                  throw new AppError(
                    ERROR_CODES.VALIDATION_ERROR,
                    'A label name is required for the add_label action.',
                    400,
                  );
                }
                const labelId = await provider.ensureLabel(accessToken, input.labelName.trim());
                await provider.modifyLabels(accessToken, messageIds, [labelId], []);
                break;
              }
            }
          },
          deps,
        );
        affected += messageIds.length;
      } catch (err) {
        if (err instanceof MailboxAuthError) {
          await handleAccountAuthFailure(account, err);
        }
        errors.push(`${account.email}: ${err instanceof Error ? err.message : 'Action failed'}`);
      }
    }

    return { affected, errors };
  },

  async listRules(): Promise<CleanupRuleRecord[]> {
    return mailboxRepository.listRules();
  },

  async createRule(input: CleanupRuleCreateInput): Promise<CleanupRuleRecord> {
    return mailboxRepository.createRule(input);
  },

  async updateRule(id: string, patch: CleanupRulePatchInput): Promise<CleanupRuleRecord> {
    const updated = await mailboxRepository.updateRule(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Cleanup rule not found.', 404);
    }
    return updated;
  },

  async deleteRule(id: string): Promise<void> {
    const deleted = await mailboxRepository.deleteRule(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Cleanup rule not found.', 404);
    }
  },

  async testRule(
    ruleId: string,
    tokenMap: MailboxTokenMap,
    deps?: MailboxServiceDeps,
  ): Promise<CleanupRuleTestResult> {
    const rule = await mailboxRepository.findRuleById(ruleId);
    if (!rule) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Cleanup rule not found.', 404);
    }

    const allAccounts = await mailboxRepository.listAccountsWithSecrets();
    const targetAccounts = rule.allAccounts
      ? allAccounts
      : allAccounts.filter((a) => rule.accountIds.includes(a.id));

    const gmailQuery = buildGmailQueryFromRule(rule.conditions);
    const preview: MailboxMessageSummary[] = [];
    const perAccountCounts: CleanupRuleTestResult['perAccountCounts'] = [];
    let totalMatched = 0;

    for (const account of targetAccounts) {
      try {
        const provider = getProviderForAccount(account, deps?.provider);
        const { listed, hydrated } = await runWithMailboxToken(
          account,
          tokenMap,
          targetAccounts.length,
          async (accessToken) => {
            const listedRes = await provider.listMessages({
              accessToken,
              query: gmailQuery,
              maxResults: MAILBOX_PREVIEW_LIMIT,
            });

            const hydratedRes = await provider.batchGetMessages(
              {
                accountId: account.id,
                email: account.email,
                colorTag: account.colorTag,
                accessToken,
              },
              listedRes.messageIds.map((m) => m.id),
            );
            return { listed: listedRes, hydrated: hydratedRes };
          },
          deps,
        );

        const { eligible } = filterMessagesBySafetyGuards(hydrated, rule.conditions);
        const matchedCount = Math.max(eligible.length, listed.resultSizeEstimate - (hydrated.length - eligible.length));
        totalMatched += Math.max(0, matchedCount);
        perAccountCounts.push({
          accountId: account.id,
          email: account.email,
          matched: Math.max(0, matchedCount),
        });

        for (const msg of eligible) {
          if (preview.length < MAILBOX_PREVIEW_LIMIT) {
            preview.push(msg);
          }
        }
      } catch (err) {
        if (err instanceof MailboxAuthError) {
          await handleAccountAuthFailure(account, err);
        }
        perAccountCounts.push({
          accountId: account.id,
          email: account.email,
          matched: 0,
          error: err instanceof Error ? err.message : 'Unable to query account',
        });
      }
    }

    return {
      ruleId: rule.id,
      plainSummary: describeCleanupRule(rule),
      gmailQuery,
      totalMatched,
      perAccountCounts,
      preview: preview
        .sort((a, b) => b.internalDateMs - a.internalDateMs)
        .slice(0, MAILBOX_PREVIEW_LIMIT),
    };
  },

  /**
   * Executes a single cleanup rule against one or all of its target accounts, enforcing:
   * - Global kill switch
   * - Mandatory dry-run on every new rule's first run
   * - Hard cap per run
   * - Permanent delete scope verification
   * - Post-fetch allow-list, starred, and important exclusions
   */
  async executeRule(
    ruleId: string,
    tokenMap: MailboxTokenMap,
    options?: {
      accountId?: string;
      forceDryRun?: boolean;
      timeBudgetMs?: number;
      deps?: MailboxServiceDeps;
    },
  ): Promise<CleanupRunRecord[]> {
    const nowFn = options?.deps?.now ?? (() => new Date());
    const [rule, settings, allAccounts] = await Promise.all([
      mailboxRepository.findRuleById(ruleId),
      mailboxRepository.getSettings(),
      mailboxRepository.listAccountsWithSecrets(),
    ]);

    if (!rule) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Cleanup rule not found.', 404);
    }

    // Safety #1: Global kill switch halts all non-dry-run execution immediately
    if (settings.killSwitch) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Global mailbox cleanup kill switch is active. Disable it in Automation Settings to run rules.',
        403,
      );
    }

    const targetAccounts = (
      rule.allAccounts ? allAccounts : allAccounts.filter((a) => rule.accountIds.includes(a.id))
    ).filter((a) => (!options?.accountId ? true : a.id === options.accountId));

    // Safety #2: First run of every new rule is strictly forced to dry-run
    const forcedFirstRunDryRun = !rule.firstRunCompleted;
    const effectiveDryRun = Boolean(options?.forceDryRun || rule.dryRun || forcedFirstRunDryRun);
    const effectiveCap = Math.max(1, Math.min(rule.maxPerRun, settings.hardCapPerRun));
    const gmailQuery = buildGmailQueryFromRule(rule.conditions);
    const createdRuns: CleanupRunRecord[] = [];
    const SUB_BATCH_SIZE = 20;

    for (const account of targetAccounts) {
      const started = nowFn();
      const errors: string[] = [];
      let matched = 0;
      let trashed = 0;
      let deleted = 0;
      const trashedMessageIds: string[] = [];

      try {
        // Safety #3: Permanent delete requires explicit opt-in scope on the account
        if (rule.action === 'delete' && !account.permanentDeleteGranted) {
          throw new Error(
            `Permanent delete skipped: ${account.email} does not have the https://mail.google.com/ opt-in scope granted.`,
          );
        }

        const provider = getProviderForAccount(account, options?.deps?.provider);

        await runWithMailboxToken(
          account,
          tokenMap,
          targetAccounts.length,
          async (accessToken) => {
            const listed = await provider.listMessages({
              accessToken,
              query: gmailQuery,
              maxResults: effectiveCap,
            });

            const idsToCheck = listed.messageIds.map((m) => m.id).slice(0, effectiveCap);

            // Process in progressive sub-batches so matched messages are trashed immediately
            // rather than waiting for all up-to-500 GET metadata calls before acting.
            for (let i = 0; i < idsToCheck.length; i += SUB_BATCH_SIZE) {
              if (
                i > 0 &&
                typeof options?.timeBudgetMs === 'number' &&
                Date.now() - started.getTime() >= options.timeBudgetMs
              ) {
                break;
              }
              const chunkIds = idsToCheck.slice(i, i + SUB_BATCH_SIZE);
              const remainingSlots = effectiveCap - matched;
              if (remainingSlots <= 0) break;

              const hydrated = await provider.batchGetMessages(
                {
                  accountId: account.id,
                  email: account.email,
                  colorTag: account.colorTag,
                  accessToken,
                },
                chunkIds,
              );

              // Safety #4: Post-fetch allow-list, starred, and important guards ALWAYS win
              const { eligible } = filterMessagesBySafetyGuards(hydrated, rule.conditions);
              const cappedEligible = eligible.slice(0, remainingSlots);
              if (cappedEligible.length === 0) continue;

              matched += cappedEligible.length;

              if (!effectiveDryRun) {
                const targetIds = cappedEligible.map((m) => m.id);
                if (rule.action === 'delete') {
                  await provider.deleteMessagesPermanently(accessToken, targetIds);
                  deleted += targetIds.length;
                } else {
                  await provider.trashMessages(accessToken, targetIds);
                  trashed += targetIds.length;
                  trashedMessageIds.push(...targetIds);
                }
              }
            }
          },
          options?.deps,
        );

        if (account.status !== 'connected') {
          await mailboxRepository
            .updateAccountStatus(account.id, 'connected', null, { lastSyncAt: nowFn() })
            .catch(() => undefined);
        }
      } catch (err) {
        if (err instanceof MailboxAuthError) {
          await handleAccountAuthFailure(account, err);
        }
        const message = err instanceof Error ? err.message : 'Cleanup execution failed';
        errors.push(message);
      }

      const undoUntil =
        trashedMessageIds.length > 0
          ? new Date(started.getTime() + MAILBOX_UNDO_WINDOW_DAYS * 86_400_000).toISOString()
          : null;

      const runRecord = await mailboxRepository.createRun({
        accountId: account.id,
        accountEmail: account.email,
        ruleId: rule.id,
        ruleName: rule.name,
        action: rule.action,
        matched,
        trashed,
        deleted,
        errors,
        dryRun: effectiveDryRun,
        forcedFirstRunDryRun,
        trashedMessageIds,
        undoAvailableUntil: undoUntil,
        startedAt: started.toISOString(),
        durationMs: Math.max(1, nowFn().getTime() - started.getTime()),
      });

      createdRuns.push(runRecord);
    }

    const hadSuccessRun = createdRuns.some((r) => r.errors.length === 0);
    await mailboxRepository.updateRule(rule.id, {
      ...(hadSuccessRun ? { firstRunCompleted: true } : {}),
      lastRunAt: nowFn(),
    });

    return createdRuns;
  },

  /**
   * Executes all enabled cleanup rules immediately in cursor-addressable micro-batches
   * (without waiting for cron) so even large multi-account cleanups complete with zero timeouts.
   */
  async runAllActiveRules(
    tokenMap: MailboxTokenMap,
    options?: {
      accountId?: string;
      cursor?: number;
      batchSize?: number;
      promoteDryRun?: boolean;
      forceDryRun?: boolean;
      skipAutoRefresh?: boolean;
      timeBudgetMs?: number;
      deps?: MailboxServiceDeps;
    },
  ): Promise<{
    totalPairs: number;
    cursor: number;
    nextCursor: number | null;
    hasMore: boolean;
    pairsProcessed: number;
    rulesEvaluated: number;
    rulesExecuted: number;
    totalMatched: number;
    totalTrashed: number;
    totalDeleted: number;
    dryRunMatches: number;
    totalErrors: number;
    truncated: boolean;
    durationMs: number;
    lastItem: { ruleName: string; accountEmail: string } | null;
    runs: CleanupRunRecord[];
    refreshedAccounts?: MailboxAccountRecord[];
  }> {
    const startedAt = Date.now();
    const budgetMs = options?.timeBudgetMs ?? 7_500;
    const [settings, rules, accounts] = await Promise.all([
      mailboxRepository.getSettings(),
      mailboxRepository.listRules(),
      mailboxRepository.listAccountsWithSecrets(),
    ]);

    if (settings.killSwitch) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Global mailbox cleanup kill switch is active. Disable it in Automation Settings to run rules.',
        403,
      );
    }

    const activeRules = rules.filter((r) => r.enabled);
    const targetAccounts = options?.accountId
      ? accounts.filter((a) => a.id === options.accountId)
      : accounts;

    // Flatten into deterministic (rule, account) micro-work pairs
    const pairs: Array<{ rule: CleanupRuleRecord; accountId: string }> = [];
    for (const rule of activeRules) {
      for (const acc of targetAccounts) {
        if (rule.allAccounts || rule.accountIds.includes(acc.id)) {
          pairs.push({ rule, accountId: acc.id });
        }
      }
    }

    const startCursor = Math.max(0, Math.floor(options?.cursor ?? 0));
    const maxBatch =
      typeof options?.batchSize === 'number' && options.batchSize > 0
        ? Math.floor(options.batchSize)
        : pairs.length;

    if (startCursor === 0 && options?.promoteDryRun) {
      for (const rule of activeRules) {
        if (rule.dryRun || !rule.firstRunCompleted) {
          await mailboxRepository.updateRule(rule.id, {
            dryRun: false,
            firstRunCompleted: true,
          });
        }
      }
    }

    const runs: CleanupRunRecord[] = [];
    const executedRuleIds = new Set<string>();
    let pairsProcessed = 0;
    let truncated = false;

    for (let idx = startCursor; idx < pairs.length && pairsProcessed < maxBatch; idx += 1) {
      const remainingMs = budgetMs - (Date.now() - startedAt);
      if (pairsProcessed > 0 && remainingMs <= 1_200) {
        truncated = true;
        break;
      }

      const pair = pairs[idx];
      if (options?.promoteDryRun && (pair.rule.dryRun || !pair.rule.firstRunCompleted)) {
        await mailboxRepository.updateRule(pair.rule.id, {
          dryRun: false,
          firstRunCompleted: true,
        });
      }

      const pairRuns = await this.executeRule(pair.rule.id, tokenMap, {
        accountId: pair.accountId,
        forceDryRun: options?.forceDryRun,
        timeBudgetMs: Math.max(2_500, remainingMs - 300),
        deps: options?.deps,
      });

      runs.push(...pairRuns);
      executedRuleIds.add(pair.rule.id);
      pairsProcessed += 1;
    }

    const nextIdx = startCursor + pairsProcessed;
    const hasMore = nextIdx < pairs.length;
    const totalMatched = runs.reduce((acc, r) => acc + r.matched, 0);
    const totalTrashed = runs.reduce((acc, r) => acc + r.trashed, 0);
    const totalDeleted = runs.reduce((acc, r) => acc + r.deleted, 0);
    const dryRunMatches = runs.filter((r) => r.dryRun).reduce((acc, r) => acc + r.matched, 0);
    const totalErrors = runs.reduce((acc, r) => acc + r.errors.length, 0);
    const lastRun = runs[runs.length - 1];

    let refreshedAccounts: MailboxAccountRecord[] | undefined;
    if (!options?.skipAutoRefresh && !hasMore && (totalTrashed > 0 || totalDeleted > 0)) {
      const refreshed = await this.refreshAccounts(tokenMap, {
        accountId: options?.accountId,
        deps: options?.deps,
      }).catch(() => null);
      if (refreshed) {
        refreshedAccounts = refreshed.accounts;
      }
    }

    return {
      totalPairs: pairs.length,
      cursor: startCursor,
      nextCursor: hasMore ? nextIdx : null,
      hasMore,
      pairsProcessed,
      rulesEvaluated: activeRules.length,
      rulesExecuted: executedRuleIds.size,
      totalMatched,
      totalTrashed,
      totalDeleted,
      dryRunMatches,
      totalErrors,
      truncated,
      durationMs: Math.max(1, Date.now() - startedAt),
      lastItem: lastRun
        ? { ruleName: lastRun.ruleName, accountEmail: lastRun.accountEmail }
        : null,
      runs,
      refreshedAccounts,
    };
  },

  async listRuns(filter: CleanupRunFilterInput): Promise<CleanupRunRecord[]> {
    return mailboxRepository.listRuns(filter);
  },

  /**
   * Restores messages trashed during a prior cleanup run within the 30-day Gmail Trash window.
   */
  async undoRun(
    runId: string,
    tokenMap: MailboxTokenMap,
    deps?: MailboxServiceDeps,
  ): Promise<{ run: CleanupRunRecord; restoredCount: number }> {
    const run = await mailboxRepository.findRunById(runId);
    if (!run) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Cleanup run log not found.', 404);
    }
    if (run.dryRun) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Dry-run logs have no trashed messages to undo.', 400);
    }
    if (run.action === 'delete') {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Permanently deleted messages cannot be restored.',
        400,
      );
    }
    if (run.undoneAt) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'This cleanup run has already been undone.', 400);
    }
    if (run.trashedMessageIds.length === 0) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'No trashed message IDs recorded for this run.', 400);
    }
    const now = deps?.now ? deps.now() : new Date();
    if (run.undoAvailableUntil && Date.parse(run.undoAvailableUntil) < now.getTime()) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'The 30-day Gmail trash restore window for this run has expired.',
        400,
      );
    }

    const account = await mailboxRepository.findAccountWithSecretById(run.accountId);
    if (!account) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Associated mailbox account was disconnected.', 404);
    }

    const provider = getProviderForAccount(account, deps?.provider);
    await runWithMailboxToken(
      account,
      tokenMap,
      1,
      (accessToken) => provider.untrashMessages(accessToken, run.trashedMessageIds),
      deps,
    );

    const updated = await mailboxRepository.markRunUndone(run.id);
    return {
      run: updated ?? { ...run, undoneAt: now.toISOString() },
      restoredCount: run.trashedMessageIds.length,
    };
  },

  async getSettings(): Promise<MailboxAutomationSettings> {
    return mailboxRepository.getSettings();
  },

  async updateSettings(
    patch: MailboxAutomationSettingsPatchInput,
  ): Promise<MailboxAutomationSettings> {
    return mailboxRepository.updateSettings(patch);
  },

  /**
   * Cron runner (`/api/cron/mailbox-cleanup`): processes enabled rules across connected
   * accounts in small batches within a 22s time budget, persists a Redis cursor to resume
   * remaining pairs on the next invocation, sends a summary email (`cleanup-report`),
   * and notifies admin on failures.
   */
  async runScheduledCleanupCron(
    timeBudgetMs = MAILBOX_CRON_TIME_BUDGET_MS,
    deps?: MailboxServiceDeps,
  ): Promise<{
    processedPairs: number;
    remainingPairs: number;
    runs: CleanupRunRecord[];
    skippedReason?: string;
    emailReportSent: boolean;
  }> {
    const startedAt = Date.now();
    const cronEnabled = await systemSettingsService.isCronEnabled('mailboxCleanup').catch(() => true);
    if (!cronEnabled) {
      return {
        processedPairs: 0,
        remainingPairs: 0,
        runs: [],
        skippedReason: 'Mailbox auto-cleanup cron is disabled in Admin → Settings.',
        emailReportSent: false,
      };
    }

    const redis = getRedis();
    const lockKey = 'cron:lock:mailbox-cleanup:v1';
    const lockAcquired = await redis
      .set(lockKey, new Date().toISOString(), { nx: true, ex: 90 })
      .catch(() => 'OK');
    if (!lockAcquired) {
      return {
        processedPairs: 0,
        remainingPairs: 0,
        runs: [],
        skippedReason: 'Skipped because another mailbox-cleanup cron run is currently active.',
        emailReportSent: false,
      };
    }

    try {
      const [settings, accounts, rules, connectedAccounts] = await Promise.all([
        mailboxRepository.getSettings(),
        mailboxRepository.listAccountsWithSecrets(),
        mailboxRepository.listRules(),
        connectedAccountRepository.listAll().catch(() => []),
      ]);

      if (settings.killSwitch) {
        return {
          processedPairs: 0,
          remainingPairs: 0,
          runs: [],
          skippedReason: 'Global mailbox cleanup kill switch is enabled.',
          emailReportSent: false,
        };
      }

      const healthyGoogleEmails = new Set(
        connectedAccounts
          .filter(
            (c) =>
              c.provider === 'google' &&
              (c.status === 'active' || c.status === 'expiring') &&
              c.hasRefreshToken,
          )
          .map((c) => c.email.toLowerCase()),
      );

      const enabledRules = rules.filter((r) => r.enabled);
      const activeAccounts = accounts.filter(
        (a) =>
          a.status === 'connected' ||
          a.status === 'error' ||
          healthyGoogleEmails.has(a.email.toLowerCase()),
      );

      const pairs: Array<{ ruleId: string; accountId: string }> = [];
      for (const rule of enabledRules) {
        for (const acc of activeAccounts) {
          if (rule.allAccounts || rule.accountIds.includes(acc.id)) {
            pairs.push({ ruleId: rule.id, accountId: acc.id });
          }
        }
      }

      if (pairs.length === 0) {
        return {
          processedPairs: 0,
          remainingPairs: 0,
          runs: [],
          skippedReason: 'No active account/rule pairs scheduled.',
          emailReportSent: false,
        };
      }

      const rawCursor = await redis
        .get<string | number>(CACHE_KEYS.mailboxCleanupCursor())
        .catch(() => null);
      const startIdx = Math.max(0, Number(rawCursor ?? 0) || 0) % pairs.length;
      const orderedPairs = [...pairs.slice(startIdx), ...pairs.slice(0, startIdx)];

      const runs: CleanupRunRecord[] = [];
      let processed = 0;

      for (const pair of orderedPairs) {
        const remainingBudget = timeBudgetMs - (Date.now() - startedAt);
        if (remainingBudget <= 1_200) {
          break;
        }
        const created = await this.executeRule(pair.ruleId, {}, {
          accountId: pair.accountId,
          timeBudgetMs: Math.max(1_500, remainingBudget - 500),
          deps,
        });
        runs.push(...created);
        processed += 1;
      }

      const nextCursor = (startIdx + processed) % pairs.length;
      await redis
        .set(CACHE_KEYS.mailboxCleanupCursor(), String(nextCursor), { ex: 60 * 60 * 48 })
        .catch(() => undefined);

      // Notify admin if any run reported errors
      const runsWithErrors = runs.filter((r) => r.errors.length > 0);
      if (runsWithErrors.length > 0) {
        await notificationRepository
          .create({
            type: 'cron',
            severity: 'error',
            title: `Mailbox cleanup reported ${runsWithErrors.length} error(s)`,
            message: runsWithErrors
              .slice(0, 3)
              .map((r) => `${r.ruleName} (${r.accountEmail}): ${r.errors[0]}`)
              .join(' | '),
            href: ADMIN_ROUTES.MAILBOXES,
          })
          .catch(() => undefined);
      }

      // Email cleanup summary via bundled EJS template `cleanup-report`
      let emailReportSent = false;
      const ownerRecipients = await resolveOwnerNotificationRecipients().catch(() => []);
      const recipient = settings.summaryEmailTo || ownerRecipients[0] || getEnv().ADMIN_EMAIL;
      const totalMatched = runs.reduce((acc, r) => acc + r.matched, 0);
      const totalTrashed = runs.reduce((acc, r) => acc + r.trashed, 0);
      const totalDeleted = runs.reduce((acc, r) => acc + r.deleted, 0);
      const totalDryRun = runs.filter((r) => r.dryRun).reduce((acc, r) => acc + r.matched, 0);
      const totalErrors = runs.reduce((acc, r) => acc + r.errors.length, 0);

      if (settings.sendSummaryEmail && recipient && runs.length > 0 && isMailerConfigured()) {
        try {
          await sendMail({
            to: recipient,
            subject: `Mailbox Cleanup Report — ${totalTrashed} trashed, ${totalDeleted} deleted (${new Date().toISOString().slice(0, 10)})`,
            template: 'cleanup-report',
            data: {
              runDate: new Date().toISOString().slice(0, 10),
              totalAccounts: new Set(runs.map((r) => r.accountId)).size,
              totalRules: new Set(runs.map((r) => r.ruleId)).size,
              totalMatched,
              totalTrashed,
              totalDeleted,
              totalDryRun,
              totalErrors,
              runs,
              adminMailboxesUrl: `${getPublicSiteUrl()}${ADMIN_ROUTES.MAILBOXES}`,
            },
          });
          emailReportSent = true;
        } catch (err) {
          logger.warn('Failed to send mailbox cleanup summary email', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      const dryRunOnlyNotice =
        totalMatched > 0 && totalTrashed === 0 && totalDeleted === 0 && totalDryRun > 0
          ? 'All matched rules are currently in Dry-Run mode; switch Dry-Run off in Admin → Mailboxes to move matched emails to Trash.'
          : undefined;

      return {
        processedPairs: processed,
        remainingPairs: Math.max(0, pairs.length - processed),
        runs,
        ...(dryRunOnlyNotice ? { skippedReason: dryRunOnlyNotice } : {}),
        emailReportSent,
      };
    } finally {
      await redis.del(lockKey).catch(() => undefined);
    }
  },
};
