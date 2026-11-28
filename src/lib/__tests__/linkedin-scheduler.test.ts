import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '@/lib/errors';
import { ERROR_CODES } from '@/constants/errors';
import { formatDateInTimezone } from '@/lib/linkedin/timezone';
import {
  computePlanDatesForWindow,
  evaluatePostSafety,
  LinkedinSchedulerService,
} from '@/services/linkedinScheduler.service';
import type {
  ContentPlanRuleRecord,
  LinkedinPostRecord,
  SchedulerSettingsRecord,
} from '@/types/linkedin';
import type { NewsIdeaRecord } from '@/types/news';

function makeSettings(overrides?: Partial<SchedulerSettingsRecord>): SchedulerSettingsRecord {
  return {
    timezone: 'Asia/Kolkata',
    approvalRequiredDefault: true,
    autopilotTypes: ['insight', 'celebration', 'news'],
    globalKillSwitch: false,
    maxPostsPerDay: 1,
    maxPostsPerWeek: 3,
    minHoursBetweenPosts: 18,
    quietDates: [],
    graceDays: 3,
    generationWindowDays: 7,
    requireVerifiedSources: true,
    blockedWords: ['guaranteed viral', '100x crypto', 'act now'],
    retryLimit: 3,
    missingImagePolicy: 'block-and-alert',
    missingImageWaitDays: 2,
    updatedAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePost(overrides?: Partial<LinkedinPostRecord>): LinkedinPostRecord {
  return {
    id: 'post_1',
    title: 'Production RAG latency checklist',
    hook: 'Latency in RAG systems usually starts before the LLM call.',
    body: 'Latency in RAG systems usually starts before the LLM call. We measured p95 retrieval overhead across hybrid vector + BM25 queries and cut tail latency by caching normalized embeddings.',
    hashtags: ['#AIEngineering', '#NextJS', '#TypeScript'],
    imageIdea: 'Latency breakdown bar chart',
    postType: 'insight',
    tone: 'professional',
    length: 'medium',
    language: 'English',
    ctaStyle: 'question',
    status: 'scheduled',
    approved: true,
    approvedAt: '2026-08-14T08:00:00.000Z',
    approvedBy: 'abhishek@abhishekgarg.dev',
    autopilot: false,
    verifiedSources: true,
    scheduledDate: '2026-08-15',
    preferredTime: '09:00 AM IST',
    scheduledFor: '2026-08-15T03:30:00.000Z',
    postedAt: null,
    publishedAt: null,
    postedUrl: null,
    linkedinUrl: null,
    linkedinPostUrn: null,
    linkedinUrn: null,
    attempts: 0,
    lastError: null,
    error: null,
    graceDays: 3,
    mediaUrl: '',
    mediaAlt: '',
    media: [],
    linkUrl: '',
    linkTitle: '',
    linkDescription: '',
    source: { kind: 'manual', refId: null },
    sourceIdeaId: null,
    targetCompanyId: null,
    articleId: null,
    planRuleId: null,
    idempotencyKey: null,
    createdReason: '',
    generationMeta: null,
    notes: '',
    suggestedMentions: [],
    impressions: 0,
    reactions: 0,
    comments: 0,
    results: { impressions: 0, reactions: 0, comments: 0, reposts: 0 },
    createdAt: '2026-08-14T08:00:00.000Z',
    updatedAt: '2026-08-14T08:00:00.000Z',
    ...overrides,
  };
}

function createFakeRedis() {
  const store = new Map<string, string>();
  return {
    get: async <T>(key: string): Promise<T | null> => (store.get(key) as T) ?? null,
    set: async (key: string, value: string, opts?: { nx?: boolean; ex?: number }): Promise<string | null> => {
      if (opts?.nx && store.has(key)) return null;
      store.set(key, value);
      return 'OK';
    },
    del: async (key: string) => {
      store.delete(key);
      return 1;
    },
  };
}

function createInMemoryRepos(initialPosts: LinkedinPostRecord[], settings: SchedulerSettingsRecord) {
  let posts = initialPosts.map((p) => structuredClone(p));
  let currentSettings = structuredClone(settings);
  const notifications: Array<Record<string, unknown>> = [];
  const audits: Array<Record<string, unknown>> = [];

  const postRepo = {
    listPosts: async () => posts.map((p) => structuredClone(p)),
    findPostById: async (id: string) => {
      const f = posts.find((p) => p.id === id);
      return f ? structuredClone(f) : null;
    },
    findByIdempotencyKey: async (key: string) => {
      const f = posts.find((p) => p.idempotencyKey === key);
      return f ? structuredClone(f) : null;
    },
    createPost: async (input: Partial<LinkedinPostRecord>) => {
      const created = makePost({
        ...input,
        id: `post_created_${posts.length + 1}`,
      });
      posts.push(created);
      return structuredClone(created);
    },
    updatePost: async (id: string, patch: Partial<LinkedinPostRecord>) => {
      const idx = posts.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      posts[idx] = { ...posts[idx], ...patch };
      return structuredClone(posts[idx]);
    },
    claimPostForPublishing: async (id: string, allowed: string[] = ['scheduled']) => {
      const idx = posts.findIndex((p) => p.id === id && allowed.includes(p.status));
      if (idx === -1) return null;
      posts[idx] = { ...posts[idx], status: 'publishing' };
      return structuredClone(posts[idx]);
    },
    findDueScheduledPostsByDate: async (todayDateKey: string) =>
      posts
        .filter((p) => p.status === 'scheduled' && p.scheduledDate && p.scheduledDate <= todayDateKey)
        .sort((a, b) => (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? ''))
        .map((p) => structuredClone(p)),
    findBlockedPosts: async () =>
      posts.filter((p) => p.status === 'blocked').map((p) => structuredClone(p)),
    findPostedSince: async (since: Date) =>
      posts
        .filter(
          (p) =>
            p.status === 'posted' &&
            Date.parse(p.publishedAt ?? p.postedAt ?? '') >= since.getTime(),
        )
        .map((p) => structuredClone(p)),
    findRecentPostsForDuplicateCheck: async () =>
      posts
        .filter((p) => p.status !== 'rejected' && p.status !== 'skipped')
        .map((p) => structuredClone(p)),
    countReviewQueue: async () => posts.filter((p) => p.status === 'auto_draft').length,
    listArticles: async () => [],
    getConnection: async () => ({ encryptedAccessToken: '', memberUrn: '' }),
  };

  const schedulerRepo = {
    getSettings: async () => structuredClone(currentSettings),
    updateSettings: async (patch: Partial<SchedulerSettingsRecord>) => {
      currentSettings = { ...currentSettings, ...patch };
      return structuredClone(currentSettings);
    },
    listPlanRules: async () => [] as ContentPlanRuleRecord[],
  };

  return {
    getPosts: () => posts,
    setPosts: (next: LinkedinPostRecord[]) => {
      posts = next;
    },
    notifications,
    audits,
    postRepo,
    schedulerRepo,
  };
}

test('1. Concurrent publish runs publish a due post at most once (atomic claim + Redis lock)', async () => {
  const settings = makeSettings();
  const due = makePost({ id: 'post_due_1', scheduledDate: '2026-08-15' });
  const repos = createInMemoryRepos([due], settings);
  let publishCalls = 0;

  // Test atomic claim directly by allowing both workers past Redis (different redis instances)
  const makeService = () =>
    new LinkedinSchedulerService({
      postRepo: repos.postRepo as never,
      schedulerRepo: repos.schedulerRepo as never,
      newsRepo: { findById: async () => null } as never,
      accountRepo: {
        findPrimaryByProvider: async () => ({
          id: 'acc_li_1',
          externalId: 'urn:li:person:abhishek',
          status: 'active',
        }),
      } as never,
      notificationRepo: { create: async () => undefined } as never,
      auditRepo: { record: async () => undefined } as never,
      redis: createFakeRedis() as never,
      now: () => new Date('2026-08-15T03:30:00.000Z'), // 09:00 AM IST
      callWithAccount: async (_id, fn) => fn('fake-access-token'),
      publishApi: async () => {
        publishCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return {
          postUrn: 'urn:li:share:999111',
          postedUrl: 'https://www.linkedin.com/feed/update/urn:li:share:999111/',
        };
      },
      sendEmail: async () => true,
    });

  const [run1, run2] = await Promise.all([
    makeService().runTaskPublishDuePosts(),
    makeService().runTaskPublishDuePosts(),
  ]);

  assert.equal(publishCalls, 1, 'LinkedIn publish API must be called exactly once');
  assert.equal(run1.posted.length + run2.posted.length, 1);
  assert.equal(repos.getPosts()[0].status, 'posted');
});

test('2. Expired token marks post blocked + sends post-blocked email, and reconnect requeues & publishes it', async () => {
  const settings = makeSettings();
  const due = makePost({ id: 'post_auth_1', scheduledDate: '2026-08-15', graceDays: 3 });
  const repos = createInMemoryRepos([due], settings);
  const sentEmails: Array<{ template: string; subject: string }> = [];
  let tokenExpired = true;
  let accountStatus: 'active' | 'needs_reconnect' = 'active';
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'owner@abhishekgarg.dev';

  try {
    const service = new LinkedinSchedulerService({
      postRepo: repos.postRepo as never,
      schedulerRepo: repos.schedulerRepo as never,
      newsRepo: { findById: async () => null } as never,
      accountRepo: {
        findPrimaryByProvider: async () => ({
          id: 'acc_li_1',
          externalId: 'urn:li:person:abhishek',
          status: accountStatus,
          lastError: null,
        }),
      } as never,
      notificationRepo: {
        create: async (n: Record<string, unknown>) => {
          repos.notifications.push(n);
        },
      } as never,
      auditRepo: { record: async () => undefined } as never,
      redis: createFakeRedis() as never,
      now: () => new Date('2026-08-15T03:30:00.000Z'),
      callWithAccount: async (_id, fn) => {
        if (tokenExpired) {
          accountStatus = 'needs_reconnect';
          throw new AppError(ERROR_CODES.UNAUTHORIZED, 'LinkedIn token expired (401 invalid_grant)', 401);
        }
        return fn('fresh-token');
      },
      publishApi: async () => ({
        postUrn: 'urn:li:share:recovered',
        postedUrl: 'https://www.linkedin.com/feed/update/urn:li:share:recovered/',
      }),
      sendEmail: async (params) => {
        sentEmails.push({ template: params.template, subject: params.subject });
        return true;
      },
    });

    // Run 1: 401 marks post blocked and sends post-blocked email
    const report1 = await service.runTaskPublishDuePosts();
    assert.equal(report1.blocked.length, 1);
    assert.equal(repos.getPosts()[0].status, 'blocked');
    assert.ok(sentEmails.some((e) => e.template === 'post-blocked'));

    // Admin reconnects LinkedIn -> requeueBlockedPostsOnReconnect
    tokenExpired = false;
    accountStatus = 'active';
    const requeued = await service.requeueBlockedPostsOnReconnect();
    assert.equal(requeued.requeued, 1);
    assert.equal(repos.getPosts()[0].status, 'scheduled');

    // Run 2: Now publishes cleanly!
    const report2 = await service.runTaskPublishDuePosts();
    assert.equal(report2.posted.length, 1);
    assert.equal(repos.getPosts()[0].status, 'posted');
  } finally {
    if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdminEmail;
  }
});

test('3. Overdue post past graceDays is marked skipped and never published', async () => {
  const settings = makeSettings({ graceDays: 3 });
  const stale = makePost({
    id: 'post_stale',
    scheduledDate: '2026-08-10', // 5 days old on Aug 15 (> 3 graceDays)
    graceDays: 3,
  });
  const repos = createInMemoryRepos([stale], settings);
  let publishCalled = false;

  const service = new LinkedinSchedulerService({
    postRepo: repos.postRepo as never,
    schedulerRepo: repos.schedulerRepo as never,
    newsRepo: { findById: async () => null } as never,
    accountRepo: {
      findPrimaryByProvider: async () => ({
        id: 'acc_li_1',
        externalId: 'urn:li:person:abhishek',
        status: 'active',
      }),
    } as never,
    notificationRepo: {
      create: async (n: Record<string, unknown>) => {
        repos.notifications.push(n);
      },
    } as never,
    auditRepo: { record: async () => undefined } as never,
    redis: createFakeRedis() as never,
    now: () => new Date('2026-08-15T03:30:00.000Z'),
    publishApi: async () => {
      publishCalled = true;
      return { postUrn: 'urn:li:share:no', postedUrl: 'https://linkedin.com' };
    },
    sendEmail: async () => true,
  });

  const report = await service.runTaskPublishDuePosts();
  assert.equal(publishCalled, false);
  assert.equal(report.skipped.length, 1);
  assert.equal(repos.getPosts()[0].status, 'skipped');
  assert.equal(repos.notifications.length, 1);
});

test('4. Daily and weekly caps roll excess posts to the next non-quiet day', async () => {
  const settings = makeSettings({
    maxPostsPerDay: 1,
    maxPostsPerWeek: 3,
    minHoursBetweenPosts: 0,
    quietDates: ['2026-08-16'], // Sunday is a quiet date -> rollover should jump to Aug 17
  });
  const p1 = makePost({ id: 'p1', title: 'First post', scheduledDate: '2026-08-15' });
  const p2 = makePost({
    id: 'p2',
    title: 'Second post same day',
    body: 'Completely distinct topic about MongoDB aggregation pipelines and compound indexes.',
    scheduledDate: '2026-08-15',
  });
  const repos = createInMemoryRepos([p1, p2], settings);

  const service = new LinkedinSchedulerService({
    postRepo: repos.postRepo as never,
    schedulerRepo: repos.schedulerRepo as never,
    newsRepo: { findById: async () => null } as never,
    accountRepo: {
      findPrimaryByProvider: async () => ({
        id: 'acc_li_1',
        externalId: 'urn:li:person:abhishek',
        status: 'active',
      }),
    } as never,
    notificationRepo: { create: async () => undefined } as never,
    auditRepo: { record: async () => undefined } as never,
    redis: createFakeRedis() as never,
    now: () => new Date('2026-08-15T03:30:00.000Z'),
    callWithAccount: async (_id, fn) => fn('token'),
    publishApi: async () => ({
      postUrn: 'urn:li:share:cap1',
      postedUrl: 'https://www.linkedin.com/feed/update/urn:li:share:cap1/',
    }),
    sendEmail: async () => true,
  });

  const report = await service.runTaskPublishDuePosts();
  assert.equal(report.posted.length, 1);
  assert.equal(report.rolledOver.length, 1);
  assert.equal(report.rolledOver[0].newDate, '2026-08-17', 'Should skip quiet date 2026-08-16');
  assert.equal(repos.getPosts()[1].scheduledDate, '2026-08-17');
  assert.equal(repos.getPosts()[1].status, 'scheduled');
});

test('5. Autopilot safety check failure moves post to auto_draft instead of publishing', async () => {
  const settings = makeSettings({
    autopilotTypes: ['news'],
    requireVerifiedSources: true,
    blockedWords: ['guaranteed viral'],
  });
  const unsafeAutopilot = makePost({
    id: 'post_unsafe',
    title: 'Unverified hype news',
    postType: 'news',
    autopilot: true,
    verifiedSources: false,
    linkUrl: '',
    body: 'This guaranteed viral trick will shock everyone! Tagging @someone for reach.',
    scheduledDate: '2026-08-15',
  });
  const repos = createInMemoryRepos([unsafeAutopilot], settings);
  let publishCalled = false;

  const evalResult = evaluatePostSafety(unsafeAutopilot, settings, []);
  assert.equal(evalResult.passed, false);
  assert.ok(evalResult.blockingFailures.length >= 4);

  const service = new LinkedinSchedulerService({
    postRepo: repos.postRepo as never,
    schedulerRepo: repos.schedulerRepo as never,
    newsRepo: { findById: async () => null } as never,
    accountRepo: {
      findPrimaryByProvider: async () => ({
        id: 'acc_li_1',
        externalId: 'urn:li:person:abhishek',
        status: 'active',
      }),
    } as never,
    notificationRepo: {
      create: async (n: Record<string, unknown>) => {
        repos.notifications.push(n);
      },
    } as never,
    auditRepo: { record: async () => undefined } as never,
    redis: createFakeRedis() as never,
    now: () => new Date('2026-08-15T03:30:00.000Z'),
    publishApi: async () => {
      publishCalled = true;
      return { postUrn: 'urn:li:share:shouldnot', postedUrl: 'https://linkedin.com' };
    },
    sendEmail: async () => true,
  });

  const report = await service.runTaskPublishDuePosts();
  assert.equal(publishCalled, false);
  assert.equal(report.downgradedToReview.length, 1);
  assert.equal(repos.getPosts()[0].status, 'auto_draft');
  assert.equal(repos.getPosts()[0].autopilot, false);
});

test('6. Content plan rules compute exact dates, respect quietDates/maxPerWeek, and never create duplicates', async () => {
  const rule: ContentPlanRuleRecord = {
    id: 'rule_mon_thu',
    name: 'Mon & Thu Verified AI News',
    enabled: true,
    type: 'news',
    recurrence: {
      kind: 'weekly',
      weekdays: [1, 4], // Monday & Thursday
      dayOfMonth: null,
      dates: [],
    },
    category: 'tech-ai',
    topicHints: ['LLM systems'],
    tone: 'professional',
    language: 'English',
    autopilot: false,
    maxPerWeek: 2,
    leadDays: 7,
    sourcePolicy: 'verified-news-only',
    summary: 'Every Monday and Thursday: a verified tech news post, needs my approval',
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  };

  // Starting Mon 2026-08-17 for 7 days -> Mon Aug 17, Thu Aug 20, Mon Aug 24 (Thu Aug 20 is quiet)
  const slots = computePlanDatesForWindow(rule, '2026-08-17', 7, ['2026-08-20']);
  const activeDates = slots.filter((s) => !s.quietDateSkipped).map((s) => s.date);
  const quietDatesSkipped = slots.filter((s) => s.quietDateSkipped).map((s) => s.date);
  assert.deepEqual(activeDates, ['2026-08-17', '2026-08-24']);
  assert.deepEqual(quietDatesSkipped, ['2026-08-20']);

  // Verify idempotent generation via runTaskGenerateUpcomingPosts
  const settings = makeSettings({ generationWindowDays: 7, quietDates: ['2026-08-20'] });
  const repos = createInMemoryRepos([], settings);
  repos.schedulerRepo.listPlanRules = async () => [rule];

  const verifiedNews: NewsIdeaRecord[] = [
    {
      id: 'news_1',
      urlHash: 'h1',
      sourceType: 'ai-grounded',
      title: 'Next.js 15 Caching Deep Dive',
      summary: 'Official release notes on caching semantics.',
      sourceName: 'Next.js Blog',
      sourceUrl: 'https://nextjs.org/blog/caching',
      finalUrl: 'https://nextjs.org/blog/caching',
      domain: 'nextjs.org',
      publishedAt: '2026-08-16T00:00:00.000Z',
      category: 'tech-ai',
      whyItMatters: 'Prevents stale data bugs.',
      postAngle: 'Share migration takeaways.',
      score: 92,
      verified: true,
      provider: 'gemini',
      fetchedAt: '2026-08-17T00:00:00.000Z',
      used: false,
      saved: false,
      dismissed: false,
      companyId: null,
      companyName: null,
      groundingQueries: [],
    },
    {
      id: 'news_2',
      urlHash: 'h2',
      sourceType: 'rss',
      title: 'TypeScript 5.8 Compiler Optimizations',
      summary: 'Faster incremental typechecking across monorepos.',
      sourceName: 'TypeScript Blog',
      sourceUrl: 'https://devblogs.microsoft.com/typescript/5-8',
      finalUrl: 'https://devblogs.microsoft.com/typescript/5-8',
      domain: 'devblogs.microsoft.com',
      publishedAt: '2026-08-16T12:00:00.000Z',
      category: 'tech-ai',
      whyItMatters: 'Cuts CI build times.',
      postAngle: 'Explain typecheck speedups.',
      score: 88,
      verified: true,
      provider: 'rss',
      fetchedAt: '2026-08-17T00:00:00.000Z',
      used: false,
      saved: false,
      dismissed: false,
      companyId: null,
      companyName: null,
      groundingQueries: [],
    },
  ];

  let aiCalls = 0;
  const service = new LinkedinSchedulerService({
    postRepo: repos.postRepo as never,
    schedulerRepo: repos.schedulerRepo as never,
    newsRepo: {
      listNewsItems: async () => ({ items: verifiedNews, counts: {} }),
      findById: async (id: string) => verifiedNews.find((n) => n.id === id) ?? null,
    } as never,
    targetRepo: { listTargets: async () => [] } as never,
    notificationRepo: { create: async () => undefined } as never,
    auditRepo: { record: async () => undefined } as never,
    redis: createFakeRedis() as never,
    now: () => new Date('2026-08-17T03:30:00.000Z'),
    generateAiPost: async () => {
      aiCalls += 1;
      return {
        data: {
          title: `Generated Technical Insight #${aiCalls}`,
          hook: 'Here is what stood out from the latest release.',
          body: `Engineering breakdown #${aiCalls}: clear, factual, grounded takeaways from production systems. In my view, predictable defaults matter most.`,
          hashtags: ['#AIEngineering', '#TypeScript'],
          imageIdea: 'Architecture sketch',
        },
        provider: 'gemini',
        modelName: 'gemini-2.5-flash',
      };
    },
  });

  const gen1 = await service.runTaskGenerateUpcomingPosts();
  assert.equal(gen1.created.length, 2);
  assert.equal(gen1.created[0].status, 'auto_draft');

  // Re-running on same day must create ZERO duplicates due to idempotencyKey
  const gen2 = await service.runTaskGenerateUpcomingPosts();
  assert.equal(gen2.created.length, 0);
  assert.equal(gen2.skippedExisting, 2);
  assert.equal(aiCalls, 2);
});

test('7. Timezone boundary (IST midnight): 18:29 UTC is Aug 14 IST (not due), 18:31 UTC is Aug 15 IST (due)', async () => {
  const beforeIstMidnight = new Date('2026-08-14T18:29:00.000Z'); // 2026-08-14 23:59 IST
  const afterIstMidnight = new Date('2026-08-14T18:31:00.000Z'); // 2026-08-15 00:01 IST

  assert.equal(formatDateInTimezone(beforeIstMidnight, 'Asia/Kolkata'), '2026-08-14');
  assert.equal(formatDateInTimezone(afterIstMidnight, 'Asia/Kolkata'), '2026-08-15');

  const settings = makeSettings({ timezone: 'Asia/Kolkata' });
  const aug15Post = makePost({ id: 'post_ist', scheduledDate: '2026-08-15' });
  const repos = createInMemoryRepos([aug15Post], settings);
  let clock = beforeIstMidnight;

  const service = new LinkedinSchedulerService({
    postRepo: repos.postRepo as never,
    schedulerRepo: repos.schedulerRepo as never,
    newsRepo: { findById: async () => null } as never,
    accountRepo: {
      findPrimaryByProvider: async () => ({
        id: 'acc_li_1',
        externalId: 'urn:li:person:abhishek',
        status: 'active',
      }),
    } as never,
    notificationRepo: { create: async () => undefined } as never,
    auditRepo: { record: async () => undefined } as never,
    redis: createFakeRedis() as never,
    now: () => clock,
    callWithAccount: async (_id, fn) => fn('token'),
    publishApi: async () => ({
      postUrn: 'urn:li:share:ist-ok',
      postedUrl: 'https://www.linkedin.com/feed/update/urn:li:share:ist-ok/',
    }),
    sendEmail: async () => true,
  });

  // At 23:59 IST on Aug 14: Aug 15 post is NOT due yet
  const rBefore = await service.runTaskPublishDuePosts();
  assert.equal(rBefore.todayDate, '2026-08-14');
  assert.equal(rBefore.checked, 0);
  assert.equal(rBefore.posted.length, 0);

  // Two minutes later (00:01 IST on Aug 15): post IS due and publishes!
  clock = afterIstMidnight;
  const rAfter = await service.runTaskPublishDuePosts();
  assert.equal(rAfter.todayDate, '2026-08-15');
  assert.equal(rAfter.posted.length, 1);
  assert.equal(repos.getPosts()[0].status, 'posted');
});

test('8. Timeout with unknown outcome checks recent LinkedIn posts before retrying to avoid duplicates', async () => {
  const settings = makeSettings();
  const due = makePost({ id: 'post_timeout', scheduledDate: '2026-08-15' });
  const repos = createInMemoryRepos([due], settings);

  const service = new LinkedinSchedulerService({
    postRepo: repos.postRepo as never,
    schedulerRepo: repos.schedulerRepo as never,
    newsRepo: { findById: async () => null } as never,
    accountRepo: {
      findPrimaryByProvider: async () => ({
        id: 'acc_li_1',
        externalId: 'urn:li:person:abhishek',
        status: 'active',
      }),
    } as never,
    notificationRepo: { create: async () => undefined } as never,
    auditRepo: { record: async () => undefined } as never,
    redis: createFakeRedis() as never,
    now: () => new Date('2026-08-15T03:30:00.000Z'),
    callWithAccount: async (_id, fn) => fn('token'),
    publishApi: async () => {
      throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'LinkedIn Posts API request timed out with unknown outcome.', 504);
    },
    listRecentApi: async () => [
      {
        urn: 'urn:li:share:already-landed',
        commentary: `${due.body}\n\n${due.hashtags.join(' ')}`,
        postedUrl: 'https://www.linkedin.com/feed/update/urn:li:share:already-landed/',
        createdAtMs: Date.parse('2026-08-15T03:29:50.000Z'),
      },
    ],
    sendEmail: async () => true,
  });

  const report = await service.runTaskPublishDuePosts();
  assert.equal(report.posted.length, 1);
  assert.equal(report.failed.length, 0);
  assert.equal(repos.getPosts()[0].status, 'posted');
  assert.equal(repos.getPosts()[0].linkedinUrn, 'urn:li:share:already-landed');
});
