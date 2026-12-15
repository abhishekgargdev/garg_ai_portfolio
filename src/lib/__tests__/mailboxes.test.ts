import assert from 'node:assert/strict';
import test from 'node:test';
import { MAILBOX_UNDO_WINDOW_DAYS } from '@/constants/mailboxes';
import {
  buildGmailQueryFromRule,
  buildUnifiedInboxGmailQuery,
  describeCleanupRule,
  filterMessagesBySafetyGuards,
  MailboxAuthError,
  sanitizeEmailHtml,
  type MailProvider,
} from '@/lib/mailboxes';
import { mailboxRepository } from '@/repositories/mailbox.repository';
import { mailboxService } from '@/services/mailbox.service';
import type { CleanupRuleConditions, MailboxMessageSummary } from '@/types/mailboxes';

function makeMessage(overrides: Partial<MailboxMessageSummary> = {}): MailboxMessageSummary {
  return {
    id: overrides.id ?? 'msg-1',
    threadId: overrides.threadId ?? 'thr-1',
    accountId: overrides.accountId ?? 'acc-1',
    accountEmail: overrides.accountEmail ?? 'owner@gmail.com',
    accountColorTag: overrides.accountColorTag ?? 'teal',
    from: overrides.from ?? 'Deals <promo@shop.example.com>',
    fromEmail: overrides.fromEmail ?? 'promo@shop.example.com',
    fromName: overrides.fromName ?? 'Deals',
    to: overrides.to ?? 'owner@gmail.com',
    subject: overrides.subject ?? 'Weekly Flash Sale',
    snippet: overrides.snippet ?? 'Save 40% today',
    date: overrides.date ?? new Date(Date.now() - 45 * 86_400_000).toISOString(),
    internalDateMs: overrides.internalDateMs ?? Date.now() - 45 * 86_400_000,
    unread: overrides.unread ?? true,
    starred: overrides.starred ?? false,
    important: overrides.important ?? false,
    hasAttachment: overrides.hasAttachment ?? false,
    labelIds: overrides.labelIds ?? ['INBOX', 'CATEGORY_PROMOTIONS', 'UNREAD'],
    category: overrides.category ?? 'promotions',
  };
}

function makeBaseConditions(overrides: Partial<CleanupRuleConditions> = {}): CleanupRuleConditions {
  return {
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
    ...overrides,
  };
}

function createMockProvider(
  messages: MailboxMessageSummary[],
  profileEmail = 'owner@gmail.com',
): {
  provider: MailProvider;
  calls: {
    trashed: string[][];
    untrashed: string[][];
    deleted: string[][];
  };
} {
  const calls = {
    trashed: [] as string[][],
    untrashed: [] as string[][],
    deleted: [] as string[][],
  };

  const provider: MailProvider = {
    kind: 'gmail',
    async getProfile() {
      return {
        email: profileEmail,
        messagesTotal: messages.length,
        threadsTotal: messages.length,
      };
    },
    async listMessages({ maxResults }) {
      const sliced = messages.slice(0, maxResults);
      return {
        messageIds: sliced.map((m) => ({ id: m.id, threadId: m.threadId })),
        nextPageToken: null,
        resultSizeEstimate: sliced.length,
      };
    },
    async batchGetMessages(_ctx, ids) {
      return messages.filter((m) => ids.includes(m.id));
    },
    async getMessageDetail(_ctx, id) {
      const found = messages.find((m) => m.id === id) ?? messages[0];
      return {
        ...found,
        sanitizedHtml: '<p>Hello</p>',
        sanitizedHtmlWithRemoteImages: '<p>Hello</p>',
        blockedRemoteImageCount: 0,
        textBody: 'Hello',
        attachments: [],
      };
    },
    async trashMessages(_token, ids) {
      calls.trashed.push([...ids]);
    },
    async untrashMessages(_token, ids) {
      calls.untrashed.push([...ids]);
    },
    async deleteMessagesPermanently(_token, ids) {
      calls.deleted.push([...ids]);
    },
    async modifyLabels() {
      return;
    },
    async ensureLabel(_token, name) {
      return `Label_${name}`;
    },
  };

  return { provider, calls };
}

test('buildGmailQueryFromRule and describeCleanupRule compile accurate query & summary', () => {
  const conditions = makeBaseConditions({
    fromDomains: ['newsletter.dev'],
    subjectContains: ['weekly digest'],
    unreadOnly: true,
    excludeSenders: ['vip@newsletter.dev'],
  });

  const query = buildGmailQueryFromRule(conditions);
  assert.match(query, /older_than:30d/);
  assert.match(query, /category:promotions/);
  assert.match(query, /from:@newsletter\.dev/);
  assert.match(query, /is:unread/);
  assert.match(query, /-is:starred/);
  assert.match(query, /-is:important/);
  assert.match(query, /-from:vip@newsletter\.dev/);
  assert.match(query, /-in:trash/);

  const summary = describeCleanupRule({
    action: 'trash',
    maxPerRun: 50,
    dryRun: true,
    conditions,
  });
  assert.match(summary, /Trash unread promotions emails/i);
  assert.match(summary, /older than 30 days/i);
  assert.match(summary, /max 50\/run/i);
  assert.match(summary, /dry-run/i);

  const inboxQuery = buildUnifiedInboxGmailQuery({
    q: 'invoice',
    unreadOnly: true,
    hasAttachment: true,
    category: 'updates',
    olderThanDays: 14,
    sender: 'stripe.com',
  });
  assert.match(inboxQuery, /invoice/);
  assert.match(inboxQuery, /is:unread/);
  assert.match(inboxQuery, /has:attachment/);
  assert.match(inboxQuery, /category:updates/);
  assert.match(inboxQuery, /older_than:14d/);
  assert.match(inboxQuery, /from:stripe\.com/);
});

test('filterMessagesBySafetyGuards enforces allow-list, starred, and important protections', () => {
  const conditions = makeBaseConditions({
    excludeStarred: true,
    excludeImportant: true,
    excludeSenders: ['vip@shop.example.com', 'bank.org'],
  });

  const messages = [
    makeMessage({ id: 'ok-1', fromEmail: 'promo@shop.example.com' }),
    makeMessage({ id: 'starred-1', fromEmail: 'promo@shop.example.com', starred: true }),
    makeMessage({ id: 'important-1', fromEmail: 'promo@shop.example.com', important: true }),
    makeMessage({ id: 'allow-exact', fromEmail: 'vip@shop.example.com' }),
    makeMessage({ id: 'allow-domain', fromEmail: 'alerts@alerts.bank.org' }),
  ];

  const { eligible, skippedBySafety } = filterMessagesBySafetyGuards(messages, conditions);
  assert.deepEqual(
    eligible.map((m) => m.id),
    ['ok-1'],
  );
  assert.equal(skippedBySafety, 4);
});

test('sanitizeEmailHtml strips dangerous scripts/handlers and blocks remote images by default', () => {
  const dirtyHtml = `
    <div>
      <script>alert('xss')</script>
      <a href="javascript:alert(1)" onclick="steal()">Click</a>
      <a href="https://example.com/docs">Safe Link</a>
      <img src="https://tracker.example.com/pixel.gif" alt="pixel" onerror="evil()" />
      <img src="https://cdn.example.com/banner.png" alt="banner" />
    </div>
  `;

  const sanitized = sanitizeEmailHtml(dirtyHtml);
  assert.equal(sanitized.blockedRemoteImageCount, 2);
  assert.doesNotMatch(sanitized.htmlBlockedImages, /<script/i);
  assert.doesNotMatch(sanitized.htmlBlockedImages, /javascript:/i);
  assert.doesNotMatch(sanitized.htmlBlockedImages, /onclick/i);
  assert.doesNotMatch(sanitized.htmlBlockedImages, /onerror/i);
  assert.doesNotMatch(sanitized.htmlBlockedImages, /tracker\.example\.com/);
  assert.match(sanitized.htmlBlockedImages, /https:\/\/example\.com\/docs/);
  assert.match(sanitized.htmlWithRemoteImages, /https:\/\/cdn\.example\.com\/banner\.png/);
});

test('executeRule forces dry-run on first execution, respects hard cap, kill switch, permanent delete lock, and undo', async () => {
  await mailboxRepository.updateSettings({
    killSwitch: false,
    hardCapPerRun: 2,
    sendSummaryEmail: false,
    summaryEmailTo: '',
  });

  const sampleMessages = [
    makeMessage({ id: 'm1' }),
    makeMessage({ id: 'm2' }),
    makeMessage({ id: 'm3' }),
  ];
  const mock = createMockProvider(sampleMessages, 'safety-test@gmail.com');

  const account = await mailboxService.connectAccount(
    {
      provider: 'gmail',
      email: 'safety-test@gmail.com',
      displayName: 'Safety Test',
      avatarUrl: '',
      scopes: ['https://www.googleapis.com/auth/gmail.modify'],
      permanentDeleteOptIn: false,
      accessToken: 'ya29.test-access-token-123456',
    },
    { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
    { provider: mock.provider },
  );

  const rule = await mailboxService.createRule({
    name: 'Test Promotions Rule',
    accountIds: [account.id],
    allAccounts: false,
    enabled: true,
    conditions: makeBaseConditions(),
    action: 'trash',
    maxPerRun: 10,
    dryRun: false, // Even though false, first run MUST be forced dry-run!
  });

  // 1) First run is forced dry-run & capped at global hardCapPerRun (2)
  const firstRuns = await mailboxService.executeRule(
    rule.id,
    { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
    { deps: { provider: mock.provider } },
  );
  assert.equal(firstRuns.length, 1);
  assert.equal(firstRuns[0].dryRun, true);
  assert.equal(firstRuns[0].forcedFirstRunDryRun, true);
  assert.equal(firstRuns[0].matched, 2);
  assert.equal(firstRuns[0].trashed, 0);
  assert.equal(mock.calls.trashed.length, 0);

  // 2) Second run executes live trash capped at 2 and records undoable message IDs
  const secondRuns = await mailboxService.executeRule(
    rule.id,
    { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
    { deps: { provider: mock.provider } },
  );
  assert.equal(secondRuns[0].dryRun, false);
  assert.equal(secondRuns[0].trashed, 2);
  assert.deepEqual(secondRuns[0].trashedMessageIds, ['m1', 'm2']);
  assert.deepEqual(mock.calls.trashed, [['m1', 'm2']]);

  // 3) Undo restores trashed messages and prevents double-undo
  const undoResult = await mailboxService.undoRun(
    secondRuns[0].id,
    { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
    { provider: mock.provider },
  );
  assert.equal(undoResult.restoredCount, 2);
  assert.deepEqual(mock.calls.untrashed, [['m1', 'm2']]);

  await assert.rejects(
    () =>
      mailboxService.undoRun(
        secondRuns[0].id,
        { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
        { provider: mock.provider },
      ),
    /already been undone/i,
  );

  // 4) Permanent delete is blocked when account lacks https://mail.google.com/
  const deleteRule = await mailboxService.createRule({
    name: 'Permanent Delete Attempt',
    accountIds: [account.id],
    allAccounts: false,
    enabled: true,
    conditions: makeBaseConditions(),
    action: 'delete',
    maxPerRun: 5,
    dryRun: false,
  });
  const delRuns = await mailboxService.executeRule(
    deleteRule.id,
    { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
    { deps: { provider: mock.provider } },
  );
  assert.equal(delRuns[0].deleted, 0);
  assert.match(delRuns[0].errors[0], /Permanent delete skipped/i);
  assert.equal(mock.calls.deleted.length, 0);

  // 5) Global kill switch halts execution
  await mailboxRepository.updateSettings({ killSwitch: true });
  await assert.rejects(
    () =>
      mailboxService.executeRule(
        rule.id,
        { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
        { deps: { provider: mock.provider } },
      ),
    /kill switch/i,
  );
  await mailboxRepository.updateSettings({ killSwitch: false });

  // 6) Undo rejects runs past the 30-day Gmail Trash window
  const expiredRun = await mailboxRepository.createRun({
    accountId: account.id,
    accountEmail: account.email,
    ruleId: rule.id,
    ruleName: rule.name,
    action: 'trash',
    matched: 1,
    trashed: 1,
    deleted: 0,
    errors: [],
    dryRun: false,
    forcedFirstRunDryRun: false,
    trashedMessageIds: ['m1'],
    undoAvailableUntil: new Date(
      Date.now() - (MAILBOX_UNDO_WINDOW_DAYS + 1) * 86_400_000,
    ).toISOString(),
    startedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
    durationMs: 120,
  });
  await assert.rejects(
    () =>
      mailboxService.undoRun(
        expiredRun.id,
        { 'safety-test@gmail.com': 'ya29.test-access-token-123456' },
        { provider: mock.provider },
      ),
    /expired/i,
  );
});

test('invalid_grant refresh failure marks account as needs_reconnect', async () => {
  const account = await mailboxService.connectAccount(
    {
      provider: 'gmail',
      email: 'revoked@gmail.com',
      displayName: 'Revoked Account',
      avatarUrl: '',
      scopes: ['https://www.googleapis.com/auth/gmail.modify'],
      permanentDeleteOptIn: false,
      refreshToken: '1//mock-refresh-token-value',
    },
    {},
  );

  const res = await mailboxService.listUnifiedMessages(
    {
      accountIds: account.id,
      q: '',
      unreadOnly: false,
      hasAttachment: false,
      category: 'all',
      olderThanDays: 0,
      sender: '',
      pageTokens: '',
      limit: 10,
    },
    {},
    {
      refreshTokenFn: async () => {
        throw new MailboxAuthError('invalid_grant', 'Token has been expired or revoked.', 401);
      },
    },
  );

  assert.equal(res.accountErrors.length, 1);
  assert.equal(res.accountErrors[0].code, 'invalid_grant');

  const accounts = await mailboxRepository.listAccounts();
  const updated = accounts.find((a) => a.id === account.id);
  assert.equal(updated?.status, 'needs_reconnect');
});

test('executeRule trashes across progressive sub-batches (>20 items) and runScheduledCleanupCron processes recovered error accounts', async () => {
  await mailboxRepository.updateSettings({
    killSwitch: false,
    hardCapPerRun: 100,
    sendSummaryEmail: false,
    summaryEmailTo: '',
  });

  const manyMessages = Array.from({ length: 25 }, (_, i) =>
    makeMessage({ id: `batch-msg-${i + 1}`, subject: `Promo ${i + 1}` }),
  );
  const mock = createMockProvider(manyMessages, 'cron-trash@gmail.com');

  const account = await mailboxService.connectAccount(
    {
      provider: 'gmail',
      email: 'cron-trash@gmail.com',
      displayName: 'Cron Trash',
      avatarUrl: '',
      scopes: ['https://www.googleapis.com/auth/gmail.modify'],
      permanentDeleteOptIn: false,
      refreshToken: '1//mock-refresh-token-cron',
    },
    {},
    { provider: mock.provider },
  );

  // Simulate transient UI sync error that previously blocked cron from processing this mailbox
  await mailboxRepository.updateAccountStatus(account.id, 'error', 'Transient timeout');

  const rule = await mailboxService.createRule({
    name: 'Cron Live Trash Rule',
    accountIds: [account.id],
    allAccounts: false,
    enabled: true,
    conditions: makeBaseConditions(),
    action: 'trash',
    maxPerRun: 50,
    dryRun: false,
  });
  await mailboxRepository.updateRule(rule.id, { firstRunCompleted: true });

  // Use explicit deps.provider + refreshTokenFn fallback after linking cleanup
  const directRuns = await mailboxService.executeRule(
    rule.id,
    { 'cron-trash@gmail.com': 'ya29.cron-token-12345' },
    {
      accountId: account.id,
      timeBudgetMs: 10_000,
      deps: { provider: mock.provider },
    },
  );
  assert.equal(directRuns.length, 1);
  assert.equal(directRuns[0].dryRun, false);
  assert.equal(directRuns[0].matched, 25);
  assert.equal(directRuns[0].trashed, 25);
  assert.equal(directRuns[0].trashedMessageIds.length, 25);
  assert.equal(mock.calls.trashed.length, 2); // 20 + 5 progressive sub-batches

  const healed = (await mailboxRepository.listAccounts()).find((a) => a.id === account.id);
  assert.equal(healed?.status, 'connected');

  // Verify runScheduledCleanupCron also processes recovered 'error' accounts without manual tokenMap
  await mailboxRepository.updateAccountStatus(account.id, 'error', 'Transient timeout before cron');
  const cronRes = await mailboxService.runScheduledCleanupCron(10_000, {
    provider: mock.provider,
    refreshTokenFn: async () => ({ accessToken: 'ya29.cron-refreshed-token', expiresIn: 3500 }),
  });
  const cronRunForRule = cronRes.runs.find((r) => r.ruleId === rule.id);
  assert.ok(cronRunForRule, 'Expected scheduled cleanup cron to execute rule on recovered error account');
  assert.equal(cronRunForRule.dryRun, false);
  assert.equal(cronRunForRule.trashed, 25);
});

test('refreshAccounts updates live profile counts, runAllActiveRules trashes immediately, and sender-all-trash query omits age/unread filters', async () => {
  await mailboxRepository.updateSettings({
    killSwitch: false,
    hardCapPerRun: 100,
    sendSummaryEmail: false,
    summaryEmailTo: '',
  });

  // Verify specific-senders query compiles without older_than or is:unread filters
  const senderQuery = buildGmailQueryFromRule({
    fromContains: ['spam@alpha.com', 'promo@beta.com'],
    fromDomains: [],
    subjectContains: [],
    categories: [],
    hasLabel: [],
    olderThanDays: 0,
    unreadOnly: false,
    excludeStarred: true,
    excludeImportant: true,
    excludeSenders: [],
  });
  assert.match(senderQuery, /\(from:spam@alpha\.com OR from:promo@beta\.com\)/);
  assert.doesNotMatch(senderQuery, /older_than:/);
  assert.doesNotMatch(senderQuery, /is:unread/);

  // Disable previously seeded/created rules so runAllActiveRules isolates this test cleanly
  const existingRules = await mailboxRepository.listRules();
  for (const r of existingRules) {
    if (r.enabled) await mailboxRepository.updateRule(r.id, { enabled: false });
  }

  const msgs = [
    makeMessage({ id: 's-1', fromEmail: 'spam@alpha.com' }),
    makeMessage({ id: 's-2', fromEmail: 'promo@beta.com' }),
  ];
  const mock = createMockProvider(msgs, 'bulk-clean@gmail.com');

  const account = await mailboxService.connectAccount(
    {
      provider: 'gmail',
      email: 'bulk-clean@gmail.com',
      displayName: 'Bulk Clean',
      avatarUrl: '',
      scopes: ['https://www.googleapis.com/auth/gmail.modify'],
      permanentDeleteOptIn: false,
      accessToken: 'ya29.bulk-token-12345',
    },
    { 'bulk-clean@gmail.com': 'ya29.bulk-token-12345' },
    { provider: mock.provider },
  );

  // Simulate error state and stale count before refreshAccounts
  await mailboxRepository.updateAccountStatus(account.id, 'error', 'Stale', {
    messagesTotal: 0,
    threadsTotal: 0,
  });

  const refreshed = await mailboxService.refreshAccounts(
    { 'bulk-clean@gmail.com': 'ya29.bulk-token-12345' },
    { accountId: account.id, deps: { provider: mock.provider } },
  );
  assert.equal(refreshed.refreshedCount, 1);
  assert.equal(refreshed.errors.length, 0);
  const syncedAcc = refreshed.accounts.find((a) => a.id === account.id);
  assert.equal(syncedAcc?.status, 'connected');
  assert.equal(syncedAcc?.messagesTotal, 2);
  assert.equal(syncedAcc?.threadsTotal, 2);

  // Create one brand-new active rule with dryRun: true and verify runAllActiveRules(promoteDryRun: true) trashes immediately
  await mailboxService.createRule({
    name: 'Trash Alpha & Beta',
    accountIds: [account.id],
    allAccounts: false,
    enabled: true,
    conditions: {
      fromContains: ['spam@alpha.com', 'promo@beta.com'],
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
    action: 'trash',
    maxPerRun: 50,
    dryRun: true,
  });

  const runAllRes = await mailboxService.runAllActiveRules(
    { 'bulk-clean@gmail.com': 'ya29.bulk-token-12345' },
    {
      accountId: account.id,
      promoteDryRun: true,
      deps: { provider: mock.provider },
    },
  );
  assert.equal(runAllRes.rulesEvaluated, 1);
  assert.equal(runAllRes.rulesExecuted, 1);
  assert.equal(runAllRes.hasMore, false);
  assert.equal(runAllRes.nextCursor, null);
  assert.equal(runAllRes.totalTrashed, 2);
  assert.deepEqual(mock.calls.trashed, [['s-1', 's-2']]);

  // Add a second active rule and verify cursor-based micro-batching (batchSize: 1)
  await mailboxService.createRule({
    name: 'Trash Promotions Second Pass',
    accountIds: [account.id],
    allAccounts: false,
    enabled: true,
    conditions: makeBaseConditions(),
    action: 'trash',
    maxPerRun: 50,
    dryRun: false,
  });

  const batch1 = await mailboxService.runAllActiveRules(
    { 'bulk-clean@gmail.com': 'ya29.bulk-token-12345' },
    {
      accountId: account.id,
      cursor: 0,
      batchSize: 1,
      promoteDryRun: true,
      skipAutoRefresh: true,
      deps: { provider: mock.provider },
    },
  );
  assert.equal(batch1.totalPairs, 2);
  assert.equal(batch1.pairsProcessed, 1);
  assert.equal(batch1.hasMore, true);
  assert.equal(batch1.nextCursor, 1);

  const batch2 = await mailboxService.runAllActiveRules(
    { 'bulk-clean@gmail.com': 'ya29.bulk-token-12345' },
    {
      accountId: account.id,
      cursor: batch1.nextCursor ?? 1,
      batchSize: 1,
      promoteDryRun: false,
      skipAutoRefresh: true,
      deps: { provider: mock.provider },
    },
  );
  assert.equal(batch2.pairsProcessed, 1);
  assert.equal(batch2.hasMore, false);
  assert.equal(batch2.nextCursor, null);
  assert.equal(batch2.totalTrashed, 2);
});
