import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as getAdminChatsHandler } from '@/app/api/admin/chats/route';
import { GET as getAdminChatSettingsHandler } from '@/app/api/admin/chats/settings/route';
import { DEFAULT_CHATBOT_SETTINGS_SEED } from '@/constants/chatbot';
import {
  AdminChatService,
  escapeCsvCell,
  maskPiiInText,
  type AdminAuditActor,
} from '@/services/adminChat.service';
import { ChatService } from '@/services/chat.service';
import type { StoredConversationRecord } from '@/repositories/chatbot.repository';
import type { AdminChatListQuery, AdminChatMessageDetail } from '@/types/chatbot';

const TEST_ACTOR: AdminAuditActor = {
  email: 'admin@abhishekgarg.dev',
  ipHash: 'deadbeef1234567890abcdef',
  userAgent: 'AdminTestSuite/1.0',
};

function makeConversation(overrides: Partial<StoredConversationRecord> = {}): StoredConversationRecord {
  const nowIso = new Date().toISOString();
  return {
    id: overrides.id ?? 'conv_001',
    sessionId: overrides.sessionId ?? 'sess_001',
    visitorId: overrides.visitorId ?? 'vis_1111222233334444',
    startedAt: overrides.startedAt ?? nowIso,
    lastMessageAt: overrides.lastMessageAt ?? nowIso,
    messageCount: overrides.messageCount ?? 4,
    pageUrl: overrides.pageUrl ?? '/projects',
    referrer: overrides.referrer ?? 'https://linkedin.com',
    device: overrides.device ?? 'desktop',
    countryCode: overrides.countryCode ?? 'IN',
    ipHash: overrides.ipHash ?? '9f86d081884c7d659a2feaa0c55ad015',
    userAgentHash: overrides.userAgentHash ?? 'ua_hash_1234',
    status: overrides.status ?? 'active',
    queryId: overrides.queryId ?? null,
    rating: overrides.rating ?? 5,
    flags: overrides.flags ?? {
      offTopic: false,
      injectionAttempt: false,
      unanswered: false,
      abusive: false,
    },
    flagged: overrides.flagged ?? false,
    reviewed: overrides.reviewed ?? false,
    summary: overrides.summary ?? null,
    tags: overrides.tags ?? ['projects'],
    notes: overrides.notes ?? '',
    firstQuestionSnippet:
      overrides.firstQuestionSnippet ??
      'Hi, reach me at recruiter.jane@acme.io or +91 98765-43210 about AI projects.',
    consentAt: overrides.consentAt ?? nowIso,
    expiresAt: overrides.expiresAt ?? new Date(Date.now() + 86_400_000 * 90).toISOString(),
  };
}

function makeMessage(overrides: Partial<AdminChatMessageDetail> = {}): AdminChatMessageDetail {
  return {
    id: overrides.id ?? 'msg_001',
    conversationId: overrides.conversationId ?? 'conv_001',
    role: overrides.role ?? 'user',
    content: overrides.content ?? 'Reach me at recruiter.jane@acme.io about your Next.js architecture.',
    blocks: overrides.blocks ?? [],
    toolCalls: overrides.toolCalls ?? [],
    sourcesUsed: overrides.sourcesUsed ?? [],
    provider: overrides.provider ?? null,
    model: overrides.model ?? null,
    tokensIn: overrides.tokensIn ?? 120,
    tokensOut: overrides.tokensOut ?? 240,
    latencyMs: overrides.latencyMs ?? 410,
    feedback: overrides.feedback ?? null,
    error: overrides.error ?? null,
    quickReplies: overrides.quickReplies ?? [],
    createdAt: overrides.createdAt ?? new Date().toISOString(),
  };
}

test('maskPiiInText and listConversations mask emails/phones in list views while preserving full transcript on detail view', async () => {
  const masked = maskPiiInText('Contact alice.smith@company.com or call +1 (415) 555-8291 today');
  assert.ok(!masked.includes('alice.smith@company.com'));
  assert.ok(masked.includes('a***@company.com'));
  assert.ok(!masked.includes('555-8291'));
  assert.ok(masked.includes('***-***-91'));

  const auditCalls: Array<Record<string, unknown>> = [];
  let capturedQuery: AdminChatListQuery | null = null;
  const sampleConv = makeConversation({
    flagged: true,
    queryId: 'qry_123',
    flags: { offTopic: false, injectionAttempt: false, unanswered: true, abusive: false },
  });
  const sampleMsg = makeMessage();

  const service = new AdminChatService({
    repository: {
      listConversationsAdmin: async (query: AdminChatListQuery) => {
        capturedQuery = query;
        return {
          records: [sampleConv],
          total: 1,
          liveCount: 1,
          countries: ['IN'],
          pages: ['/projects'],
        };
      },
      findConversationByIdAdmin: async () => sampleConv,
      listMessagesAdmin: async () => [sampleMsg],
      isVisitorBlocked: async () => false,
    } as never,
    audit: {
      record: async (entry: Record<string, unknown>) => {
        auditCalls.push(entry);
      },
    } as never,
  });

  const query: AdminChatListQuery = {
    page: 1,
    limit: 20,
    sortBy: 'lastMessageAt',
    sortOrder: 'desc',
    hasQuery: 'true',
    unanswered: 'true',
    flagged: 'true',
    status: 'all',
    device: 'desktop',
    country: 'IN',
    search: 'projects',
  };

  const list = await service.listConversations(query);
  assert.equal(list.items.length, 1);
  assert.equal(list.liveCount, 1);
  assert.equal((capturedQuery as AdminChatListQuery | null)?.hasQuery, 'true');
  assert.equal((capturedQuery as AdminChatListQuery | null)?.unanswered, 'true');
  assert.equal((capturedQuery as AdminChatListQuery | null)?.flagged, 'true');
  // List snippet must be masked and never contain raw IP
  assert.ok(!list.items[0].firstQuestionSnippet.includes('recruiter.jane@acme.io'));
  assert.ok(!list.items[0].firstQuestionSnippet.includes('98765-43210'));
  assert.equal(list.items[0].ipHashPrefix.length, 12);

  // Detail view preserves full message content and logs chat.view in AuditLog
  const detail = await service.getConversationDetail(sampleConv.id, TEST_ACTOR);
  assert.ok(detail.messages[0].content.includes('recruiter.jane@acme.io'));
  assert.equal(auditCalls.length, 1);
  assert.equal(auditCalls[0].action, 'chat.view');
  assert.equal(auditCalls[0].entityId, sampleConv.id);
});

test('CSV and JSON exports neutralize spreadsheet formulas, omit raw IPs, and record audit logs', async () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+2'), `"'+1+2"`);
  assert.equal(escapeCsvCell('-SUM(A1:A2)'), `"'-SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('@HYPERLINK("http://evil")'), `"'@HYPERLINK(""http://evil"")"`);
  assert.equal(escapeCsvCell('Normal question'), '"Normal question"');

  const auditCalls: Array<Record<string, unknown>> = [];
  const formulaConv = makeConversation({
    id: 'conv_formula',
    firstQuestionSnippet: '=HYPERLINK("https://evil.test","click") email me at bob@test.io',
    summary: '+SUM(1,2) summary',
  });

  const service = new AdminChatService({
    repository: {
      listConversationsAdmin: async () => ({
        records: [formulaConv],
        total: 1,
        liveCount: 0,
        countries: ['IN'],
        pages: ['/'],
      }),
    } as never,
    audit: {
      record: async (entry: Record<string, unknown>) => {
        auditCalls.push(entry);
      },
    } as never,
  });

  const baseQuery: AdminChatListQuery = {
    page: 1,
    limit: 20,
    sortBy: 'lastMessageAt',
    sortOrder: 'desc',
    hasQuery: 'all',
    unanswered: 'all',
    flagged: 'all',
    status: 'all',
    device: 'all',
  };

  const csvRes = await service.exportConversations({ ...baseQuery, format: 'csv' }, TEST_ACTOR);
  assert.equal(csvRes.count, 1);
  assert.ok(csvRes.contentType.includes('text/csv'));
  assert.ok(csvRes.body.includes(`"'=HYPERLINK(`));
  assert.ok(csvRes.body.includes(`"'+SUM(1,2) summary"`));
  assert.ok(!csvRes.body.includes('bob@test.io'));

  const jsonRes = await service.exportConversations({ ...baseQuery, format: 'json' }, TEST_ACTOR);
  assert.equal(jsonRes.count, 1);
  const parsed = JSON.parse(jsonRes.body) as {
    count: number;
    conversations: Array<Record<string, unknown>>;
  };
  assert.equal(parsed.count, 1);
  assert.equal('ip' in parsed.conversations[0], false);
  assert.ok(!String(parsed.conversations[0].firstQuestionSnippet).includes('bob@test.io'));

  assert.equal(auditCalls.length, 2);
  assert.equal(auditCalls[0].action, 'chat.export');
  assert.equal(auditCalls[1].action, 'chat.export');
});

test('runDailyChatMaintenance purges expired chats, auto-closes inactive chats, summarizes in batches, and deduplicates Monday weekly digest', async () => {
  const redisStore = new Map<string, string>();
  const sentEmails: Array<Record<string, unknown>> = [];
  const updatedSummaries: Array<{ id: string; summary: string }> = [];
  let cleanupDaysCalled: number | null = null;
  let closeInactiveMinutesCalled: number | null = null;

  const fakeRedis = {
    get: async <T>(key: string): Promise<T | null> => (redisStore.get(key) as T) ?? null,
    set: async (key: string, value: string): Promise<string> => {
      redisStore.set(key, value);
      return 'OK';
    },
  };

  const unsummarized = [
    makeConversation({ id: 'conv_sum_1', summary: null }),
    makeConversation({ id: 'conv_sum_2', summary: null }),
  ];

  // Monday 2026-11-30T06:00:00Z (getUTCDay() === 1)
  let currentDate = new Date('2026-11-30T06:00:00.000Z');
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'owner@abhishekgarg.dev';

  try {
    const service = new AdminChatService({
      now: () => currentDate,
      redis: fakeRedis as never,
      mailerReady: () => true,
      sendEmail: (async (payload: Record<string, unknown>) => {
        sentEmails.push(payload);
        return { messageId: 'msg_digest_1' };
      }) as never,
      aiGenerate: (async () => ({
        text: 'Visitor asked about Abhishek Garg projects and AI stack.',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        tokensIn: 50,
        tokensOut: 20,
        latencyMs: 120,
      })) as never,
      repository: {
        getOrCreateSettings: async () => ({
          ...DEFAULT_CHATBOT_SETTINGS_SEED,
          retentionDays: 45,
        }),
        cleanupExpiredConversationsAndMessages: async (days: number) => {
          cleanupDaysCalled = days;
          return { deletedConversations: 3, deletedMessages: 14 };
        },
        closeInactiveConversations: async (minutes: number) => {
          closeInactiveMinutesCalled = minutes;
          return 2;
        },
        listConversationsNeedingSummary: async () => unsummarized,
        findConversationByIdAdmin: async (id: string) =>
          unsummarized.find((c) => c.id === id) ?? null,
        listMessagesAdmin: async (id: string) => [
          makeMessage({ conversationId: id, role: 'user', content: 'Tell me about your AI work' }),
        ],
        updateConversation: async (id: string, patch: { summary?: string }) => {
          if (patch.summary) {
            updatedSummaries.push({ id, summary: patch.summary });
          }
          return unsummarized.find((c) => c.id === id) ?? null;
        },
        listConversationsAndMessagesSince: async () => ({
          conversations: unsummarized,
          messages: [
            makeMessage({ role: 'user', content: 'What is your experience with RAG?' }),
            makeMessage({ role: 'assistant', content: 'Abhishek built production RAG systems.', provider: 'gemini' }),
          ],
        }),
      } as never,
    });

    // 1. First Monday run: cleans up, closes inactive, summarizes 2 chats, sends weekly digest once
    const mondayRun1 = await service.runDailyChatMaintenance({
      timeBudgetMs: 10_000,
      summaryBatchSize: 5,
    });
    assert.equal(cleanupDaysCalled, 45);
    assert.equal(closeInactiveMinutesCalled, 30);
    assert.equal(mondayRun1.deletedConversations, 3);
    assert.equal(mondayRun1.deletedMessages, 14);
    assert.equal(mondayRun1.autoClosedConversations, 2);
    assert.equal(mondayRun1.summarizedConversations, 2);
    assert.equal(mondayRun1.weeklyDigestSent, true);
    assert.equal(updatedSummaries.length, 2);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].template, 'chat-weekly-digest');

    // 2. Second run on the same Monday: Redis dedupe prevents duplicate weekly digest email
    const mondayRun2 = await service.runDailyChatMaintenance({
      timeBudgetMs: 10_000,
      summaryBatchSize: 5,
    });
    assert.equal(mondayRun2.weeklyDigestSent, false);
    assert.equal(sentEmails.length, 1);

    // 3. Tuesday run (2026-12-01, getUTCDay() === 2): never sends weekly digest
    currentDate = new Date('2026-12-01T06:00:00.000Z');
    redisStore.clear();
    const tuesdayRun = await service.runDailyChatMaintenance({
      timeBudgetMs: 10_000,
      summaryBatchSize: 5,
    });
    assert.equal(tuesdayRun.weeklyDigestSent, false);
    assert.equal(sentEmails.length, 1);
  } finally {
    if (prevAdminEmail === undefined) {
      delete process.env.ADMIN_EMAIL;
    } else {
      process.env.ADMIN_EMAIL = prevAdminEmail;
    }
  }
});

test('admin chat API handlers enforce authentication and blockVisitor logs audit + blocks public chat sessions', async () => {
  // 1. Unauthenticated requests to /api/admin/chats and /api/admin/chats/settings return 401
  const reqList = new NextRequest('http://localhost:3000/api/admin/chats', { method: 'GET' });
  const resList = await getAdminChatsHandler(reqList, { params: Promise.resolve({}) });
  assert.equal(resList.status, 401);
  const bodyList = (await resList.json()) as { success: boolean; error: { code: string } | null };
  assert.equal(bodyList.success, false);
  assert.equal(bodyList.error?.code, 'UNAUTHORIZED');

  const reqSettings = new NextRequest('http://localhost:3000/api/admin/chats/settings', { method: 'GET' });
  const resSettings = await getAdminChatSettingsHandler(reqSettings, { params: Promise.resolve({}) });
  assert.equal(resSettings.status, 401);

  // 2. Blocking a visitor logs chat.block and deleting logs chat.delete
  const auditActions: string[] = [];
  const blockedVisitorId = 'vis_blocked_9999888877776666';
  const adminSvc = new AdminChatService({
    repository: {
      findConversationByIdAdmin: async (id: string) => makeConversation({ id }),
      deleteConversationsAdmin: async () => ({ deletedConversations: 1, deletedMessages: 4 }),
      blockVisitor: async (input: { type: 'visitorId' | 'ipHash'; value: string; reason: string; blockedBy: string }) => ({
        id: 'blk_001',
        type: input.type,
        value: input.value,
        reason: input.reason,
        blockedBy: input.blockedBy,
        createdAt: new Date().toISOString(),
      }),
    } as never,
    audit: {
      record: async (entry: { action: string }) => {
        auditActions.push(entry.action);
      },
    } as never,
  });

  await adminSvc.blockVisitor(
    { type: 'visitorId', value: blockedVisitorId, reason: 'Prompt injection spam' },
    TEST_ACTOR,
  );
  await adminSvc.deleteConversation('conv_001', TEST_ACTOR);

  assert.deepEqual(auditActions, ['chat.block', 'chat.delete']);

  // 3. Public ChatService refuses to start a session for a blocked visitor
  const chatSvc = new ChatService({
    repository: {
      getOrCreateSettings: async () => DEFAULT_CHATBOT_SETTINGS_SEED,
      isVisitorBlocked: async (visitorId: string) => visitorId === blockedVisitorId,
    } as never,
  });

  const blockedSession = await chatSvc.startOrResumeSession(
    { pageUrl: '/', referrer: '', device: 'desktop', forceNew: true, consentAccepted: true },
    {
      visitorId: blockedVisitorId,
      clientIp: '203.0.113.55',
      userAgent: 'TestBrowser/1.0',
      countryCode: 'IN',
    },
  );
  assert.equal(blockedSession.enabled, false);
  assert.equal(blockedSession.conversation, null);
});
