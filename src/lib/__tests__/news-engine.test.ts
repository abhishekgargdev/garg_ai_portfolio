import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertSafePublicUrl,
  deduplicateNewsItems,
  fetchGeminiGroundedNews,
  GroundedRateLimitError,
  isPrivateOrReservedIp,
  resolveFinalUrlSafe,
  type SafePageHeadResult,
} from '@/lib/ai/news';
import {
  canAutoScheduleLinkedinPost,
  getGroundedBudgetStatus,
  newsService,
  processAndVerifyCandidates,
  type NewsCandidateInput,
} from '@/services/news.service';
import { newsRepository } from '@/repositories/news.repository';

const FIXED_NOW = new Date('2026-11-25T10:00:00.000Z');

function mockVerifiedHead(titleMap: Record<string, string>) {
  return async (url: string): Promise<SafePageHeadResult> => {
    const title = titleMap[url] ?? '';
    const domain = new URL(url).hostname.replace(/^www\./, '');
    return {
      ok: Boolean(title),
      finalUrl: url,
      domain,
      status: title ? 200 : 404,
      title,
      description: title,
    };
  };
}

test('1. Grounded search success returns verified news items with resolved URLs', async () => {
  await newsRepository.updateSettings({
    newsMode: 'ai-grounded',
    dailyGroundedBudget: 8,
    itemsPerCategory: 5,
    maxAgeDays: 3,
  });

  let groundedCalls = 0;
  let rssCalls = 0;

  const summary = await newsService.refreshNews(
    { categories: ['tech-ai'], force: true },
    {
      now: () => FIXED_NOW,
      envNewsMode: 'ai-grounded',
      groundedCaller: async () => {
        groundedCalls += 1;
        return {
          text: JSON.stringify([
            {
              title: 'Next.js 16 introduces faster Turbopack builds for TypeScript apps',
              summary:
                'Vercel announced Next.js 16 with persistent Turbopack caching and improved Server Action streaming for TypeScript web applications.',
              sourceName: 'Next.js Blog',
              sourceUrl: 'https://nextjs.org/blog/next-16-turbopack',
              publishedAt: '2026-11-25T06:00:00.000Z',
              whyItMatters:
                'Faster incremental builds directly cut CI/CD lead times for production Next.js teams.',
              postAngle:
                'Share how persistent build caches remove friction in large TypeScript monorepos.',
            },
            {
              title: 'Anthropic publishes production tool-calling evaluation guide for agents',
              summary:
                'Anthropic released a technical handbook detailing deterministic tool schemas and eval loops for LLM agents in enterprise backends.',
              sourceName: 'Anthropic Engineering',
              sourceUrl: 'https://anthropic.com/engineering/tool-calling-evals',
              publishedAt: '2026-11-24T14:00:00.000Z',
              whyItMatters:
                'Structured evals are essential for shipping reliable financial conversational AI systems.',
              postAngle:
                'Compare schema-first LLM tool validation with our own production guardrail pipeline.',
            },
          ]),
          webSearchQueries: ['Next.js 16 release', 'Anthropic tool calling evals'],
          groundingChunks: [
            { uri: 'https://nextjs.org/blog/next-16-turbopack', title: 'Next.js 16 Turbopack' },
            {
              uri: 'https://anthropic.com/engineering/tool-calling-evals',
              title: 'Tool calling evaluation guide',
            },
          ],
        };
      },
      fetchPageHead: mockVerifiedHead({
        'https://nextjs.org/blog/next-16-turbopack':
          'Next.js 16 introduces faster Turbopack builds | Next.js Blog',
        'https://anthropic.com/engineering/tool-calling-evals':
          'Production tool-calling evaluation guide for LLM agents - Anthropic',
      }),
      rssFetcher: async () => {
        rssCalls += 1;
        return { items: [], providerLabel: 'rss-free' };
      },
    },
  );

  assert.equal(groundedCalls, 1);
  assert.equal(rssCalls, 0, 'Should not fall back to RSS when Layer 1 returns >= 2 verified items');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.effectiveMode, 'ai-grounded');

  const feed = await newsService.getNewsFeed(
    { category: 'tech-ai', search: 'Turbopack', verifiedOnly: true, includeDismissed: false, limit: 10 },
    { now: () => FIXED_NOW, envNewsMode: 'ai-grounded' },
  );
  assert.ok(feed.items.length >= 1);
  assert.equal(feed.items[0].verified, true);
  assert.equal(feed.items[0].domain, 'nextjs.org');
});

test('2. Grounded search 429 rate-limit falls back cleanly to Layer 2 RSS', async () => {
  await newsRepository.updateSettings({
    newsMode: 'ai-grounded',
    dailyGroundedBudget: 10,
    maxAgeDays: 3,
  });

  let rssCalled = false;

  const summary = await newsService.refreshNews(
    { categories: ['web-js'], force: true },
    {
      now: () => FIXED_NOW,
      envNewsMode: 'ai-grounded',
      groundedCaller: async () => {
        throw new GroundedRateLimitError('429 RESOURCE_EXHAUSTED', 429, false);
      },
      rssFetcher: async () => {
        rssCalled = true;
        return {
          providerLabel: 'rss-free+ai-rank',
          items: [
            {
              sourceType: 'rss',
              title: 'TypeScript 5.9 improves inference speed on large Next.js codebases',
              summary:
                'TypeScript 5.9 introduces optimized control-flow checks reducing typecheck latency across large React and Node.js repositories.',
              sourceName: 'TypeScript Blog',
              sourceUrl: 'https://devblogs.microsoft.com/typescript/announcing-ts-5-9',
              publishedAt: '2026-11-25T02:00:00.000Z',
              whyItMatters: 'Lower typecheck latency keeps strict TypeScript ergonomic at scale.',
              postAngle: 'Explain why strict TypeScript pays off once compiler latency stays low.',
              aiRelevanceHint: 90,
            },
          ],
        };
      },
      fetchPageHead: mockVerifiedHead({
        'https://devblogs.microsoft.com/typescript/announcing-ts-5-9':
          'Announcing TypeScript 5.9 inference speed improvements',
      }),
    },
  );

  assert.equal(rssCalled, true, 'Layer 2 RSS fallback must run after grounded 429');
  assert.equal(summary.totalProcessed, 1);
  assert.match(summary.providersByCategory['web-js'] ?? '', /rss/i);
});

test('3. Item without a valid http(s) URL is strictly discarded', async () => {
  const groundedRes = await fetchGeminiGroundedNews(
    {
      category: 'tech-ai',
      maxItems: 5,
      maxAgeDays: 2,
      regions: ['India'],
      keywords: ['LLM'],
    },
    {
      caller: async () => ({
        text: JSON.stringify([
          {
            title: 'Unsourced hallucinated model announcement',
            summary: 'Claimed release with no real link attached to verify.',
            sourceName: 'Unknown',
            sourceUrl: '',
            publishedAt: '2026-11-25T05:00:00.000Z',
            whyItMatters: 'Should never pass validation.',
            postAngle: 'Should be discarded.',
          },
          {
            title: 'JavaScript pseudo-scheme link attempt',
            summary: 'Attempt with invalid scheme that must be rejected.',
            sourceName: 'BadSource',
            sourceUrl: 'javascript:alert(1)',
            publishedAt: '2026-11-25T05:00:00.000Z',
            whyItMatters: 'Unsafe scheme.',
            postAngle: 'Must be discarded.',
          },
          {
            title: 'Valid sourced story about Node.js 24 LTS release',
            summary: 'Node.js 24 enters LTS with built-in test runner improvements and V8 updates.',
            sourceName: 'Node.js Blog',
            sourceUrl: 'https://nodejs.org/en/blog/release/v24-lts',
            publishedAt: '2026-11-25T05:00:00.000Z',
            whyItMatters: 'Directly relevant to Node.js backend upgrades.',
            postAngle: 'Highlight safe upgrade checklist for Node.js LTS migrations.',
          },
        ]),
        webSearchQueries: ['Node.js 24 LTS'],
        groundingChunks: [],
      }),
    },
  );

  assert.equal(groundedRes.items.length, 1);
  assert.equal(groundedRes.items[0].sourceUrl, 'https://nodejs.org/en/blog/release/v24-lts');
});

test('4. Stale item older than configured age window is rejected', async () => {
  const candidates: NewsCandidateInput[] = [
    {
      sourceType: 'rss',
      title: 'Old story from 12 days ago about React Server Components',
      summary: 'Published well before the 2-day recency window.',
      sourceName: 'Tech Blog',
      sourceUrl: 'https://react.dev/blog/old-story-12-days',
      publishedAt: '2026-11-13T08:00:00.000Z',
      whyItMatters: 'Too old for daily news.',
      postAngle: 'Skip stale item.',
      provider: 'rss-free',
    },
    {
      sourceType: 'rss',
      title: 'Fresh story from 6 hours ago about React compiler',
      summary: 'Published within the active 2-day window.',
      sourceName: 'React Blog',
      sourceUrl: 'https://react.dev/blog/fresh-compiler-update',
      publishedAt: '2026-11-25T04:00:00.000Z',
      whyItMatters: 'Timely engineering release.',
      postAngle: 'Discuss compiler memoization impact.',
      provider: 'rss-free',
    },
  ];

  const processed = await processAndVerifyCandidates({
    candidates,
    category: 'web-js',
    maxAgeDays: 2,
    blockedDomains: [],
    skillKeywords: ['React', 'Next.js'],
    targets: [],
    userKeywords: ['React'],
    itemsPerCategory: 5,
    now: FIXED_NOW,
    deps: {
      fetchPageHead: mockVerifiedHead({
        'https://react.dev/blog/fresh-compiler-update': 'Fresh React compiler update - React Blog',
      }),
    },
  });

  assert.equal(processed.length, 1);
  assert.equal(processed[0].finalUrl, 'https://react.dev/blog/fresh-compiler-update');
});

test('5. Duplicate URL-hash and near-duplicate titles are removed', () => {
  const deduped = deduplicateNewsItems([
    {
      urlHash: 'hash-a',
      title: 'OpenAI launches structured outputs update for JSON schemas',
      score: 92,
      verified: true,
    },
    {
      urlHash: 'hash-a',
      title: 'OpenAI launches structured outputs update for JSON schemas',
      score: 75,
      verified: false,
    },
    {
      urlHash: 'hash-b',
      title: 'OpenAI launches structured outputs update for JSON schemas in API',
      score: 80,
      verified: true,
    },
    {
      urlHash: 'hash-c',
      title: 'RBI expands UPI AutoPay limits for recurring financial payments',
      score: 88,
      verified: true,
    },
  ]);

  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].urlHash, 'hash-a');
  assert.equal(deduped[1].urlHash, 'hash-c');
});

test('6. Unverified news item is strictly blocked from auto-scheduler', () => {
  const blocked = canAutoScheduleLinkedinPost(
    { sourceIdeaId: 'news-unverified-1', title: 'Unverified story draft' },
    { verified: false, sourceType: 'ai-grounded' },
  );
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason ?? '', /unverified/i);

  const allowed = canAutoScheduleLinkedinPost(
    { sourceIdeaId: 'news-verified-1', title: 'Verified story draft' },
    { verified: true, sourceType: 'ai-grounded' },
  );
  assert.equal(allowed.allowed, true);
});

test('7. Exhausted daily grounded budget switches automatically to RSS-only mode', async () => {
  const budgetDate = new Date('2026-12-01T08:00:00.000Z');
  await newsRepository.updateSettings({
    newsMode: 'ai-grounded',
    dailyGroundedBudget: 1,
    maxAgeDays: 3,
  });

  let groundedCalls = 0;
  let rssCalls = 0;

  // First call consumes the single daily grounded call
  await newsService.refreshNews(
    { categories: ['fintech'], force: true },
    {
      now: () => budgetDate,
      envNewsMode: 'ai-grounded',
      groundedCaller: async () => {
        groundedCalls += 1;
        return {
          text: JSON.stringify([
            {
              title: 'NPCI reports record UPI real-time payment throughput in India',
              summary: 'NPCI shared updated monthly UPI transaction volume and latency metrics.',
              sourceName: 'LiveMint',
              sourceUrl: 'https://livemint.com/fintech/npci-upi-record-throughput',
              publishedAt: '2026-12-01T06:00:00.000Z',
              whyItMatters: 'Shows reliability engineering demands in Indian fintech infrastructure.',
              postAngle: 'Break down idempotency patterns needed at UPI transaction scale.',
            },
            {
              title: 'RBI outlines guardrails for AI credit underwriting models',
              summary: 'RBI published explainability guidance for ML and LLM systems in digital lending.',
              sourceName: 'Economic Times',
              sourceUrl: 'https://economictimes.indiatimes.com/rbi-ai-lending-guardrails',
              publishedAt: '2026-12-01T05:00:00.000Z',
              whyItMatters: 'Directly aligns with production AI governance in financial services.',
              postAngle: 'Share practical audit logging patterns for financial AI chatbots.',
            },
          ]),
          webSearchQueries: ['UPI NPCI', 'RBI AI'],
          groundingChunks: [],
        };
      },
      fetchPageHead: mockVerifiedHead({
        'https://livemint.com/fintech/npci-upi-record-throughput':
          'NPCI reports record UPI real-time payment throughput',
        'https://economictimes.indiatimes.com/rbi-ai-lending-guardrails':
          'RBI outlines guardrails for AI credit underwriting models',
      }),
      rssFetcher: async () => {
        rssCalls += 1;
        return { items: [], providerLabel: 'rss-free' };
      },
    },
  );

  const budgetAfterFirst = await getGroundedBudgetStatus(1, budgetDate);
  assert.equal(budgetAfterFirst.exhausted, true);
  assert.equal(budgetAfterFirst.remaining, 0);

  // Second refresh on the same IST day MUST NOT invoke Layer 1 grounded search
  const secondSummary = await newsService.refreshNews(
    { categories: ['cloud-devops'], force: true },
    {
      now: () => budgetDate,
      envNewsMode: 'ai-grounded',
      groundedCaller: async () => {
        groundedCalls += 1;
        throw new Error('Grounded search should NOT be called once budget is exhausted');
      },
      rssFetcher: async () => {
        rssCalls += 1;
        return {
          providerLabel: 'rss-free+ai-rank',
          items: [
            {
              sourceType: 'rss',
              title: 'Kubernetes 1.33 reduces sidecar startup latency for containerized AI workloads',
              summary: 'Kubernetes 1.33 ships native sidecar optimizations for faster pod readiness.',
              sourceName: 'Cloudflare Blog',
              sourceUrl: 'https://blog.cloudflare.com/k8s-1-33-sidecar-latency',
              publishedAt: '2026-12-01T04:00:00.000Z',
              whyItMatters: 'Improves cold-start behavior for Python and Node microservices.',
              postAngle: 'Explain why container readiness tuning matters for LLM API gateways.',
            },
          ],
        };
      },
      fetchPageHead: mockVerifiedHead({
        'https://blog.cloudflare.com/k8s-1-33-sidecar-latency':
          'Kubernetes 1.33 reduces sidecar startup latency',
      }),
    },
  );

  assert.equal(groundedCalls, 1, 'Layer 1 must not run after budget exhaustion');
  assert.equal(rssCalls, 1, 'Layer 2 RSS must run when budget is exhausted');
  assert.equal(secondSummary.effectiveMode, 'rss-only');
  assert.match(secondSummary.rssOnlyReason ?? '', /exhausted/i);
});

test('8. SSRF protection blocks loopback, RFC1918, cloud metadata, DNS rebinding, and private redirects', async () => {
  // Direct private/reserved IP checks
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.10'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  // Blocked URLs
  for (const dangerous of [
    'http://127.0.0.1:3000/admin',
    'http://localhost/api/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.20.30.40/internal',
    'http://metadata.google.internal/computeMetadata/v1/',
    'file:///etc/passwd',
    'https://user:pass@example.com/secret',
  ]) {
    const check = await assertSafePublicUrl(dangerous, { skipDns: true });
    assert.equal(check.safe, false, `Expected ${dangerous} to be blocked`);
  }

  // DNS rebinding to private IP must be blocked
  const rebindCheck = await assertSafePublicUrl('https://rebind.attacker.example/news', {
    dnsLookup: async () => ['169.254.169.254'],
  });
  assert.equal(rebindCheck.safe, false);

  // Redirect hop pointing to private IP must be blocked
  const redirectRes = await resolveFinalUrlSafe('https://public-redirector.example/go', {
    dnsLookup: async (host) => (host === 'public-redirector.example' ? ['93.184.216.34'] : ['127.0.0.1']),
    fetchImpl: async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1:3000/api/admin/settings' },
      }),
  });
  assert.equal(redirectRes.ok, false);
  assert.match(redirectRes.reason ?? '', /private|reserved|blocked/i);
});
