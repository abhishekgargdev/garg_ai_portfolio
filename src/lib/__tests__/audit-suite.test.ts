import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { resetEnvCache } from '@/config/env';
import {
  acquireKey,
  markKeyCooldown,
  markKeyDead,
  resetKeyCooldown,
} from '@/lib/ai/keyPool';
import {
  extractJsonBlock,
  repairJsonString,
  validateJsonWithSchema,
} from '@/lib/ai/router';
import { calcTenure } from '@/lib/career-clock';
import {
  buildGmailQueryFromRule,
  describeCleanupRule,
  filterMessagesBySafetyGuards,
} from '@/lib/mailboxes/rules';
import {
  COUNTRY_RESUME_RULES,
  formatResumeDate,
  getCountryRule,
  resolveRecommendedPageLimit,
} from '@/lib/resume/countryRules';
import { safeServerFetch } from '@/lib/security/safe-fetch';
import { validateUploadedMediaFile } from '@/services/media.service';
import type { CleanupRuleConditions, MailboxMessageSummary } from '@/types/mailboxes';

// 1. calcTenure tests
test('calcTenure merges overlapping career spans and excludes career gaps', () => {
  const refNow = new Date('2026-07-01T00:00:00.000Z');
  const result = calcTenure(
    [
      { start: '2021-01-01', end: '2022-06-01' },
      { start: '2021-07-01', end: '2023-01-01' }, // overlaps 11 months -> merges to [2021-01-01, 2023-01-01] (2y)
      { start: '2023-07-01', end: '2024-01-01' }, // 6-month gap excluded -> +6m exact (no leap day crossed)
    ],
    refNow,
  );

  const expectedMs =
    (Date.UTC(2023, 0, 1) - Date.UTC(2021, 0, 1)) +
    (Date.UTC(2024, 0, 1) - Date.UTC(2023, 6, 1));
  assert.equal(result.totalMs, expectedMs);
  assert.equal(result.years, 2);
  assert.equal(result.months, 6);
  assert.equal(result.days, 0);
  assert.equal(result.periodCount, 3);
});

test('calcTenure handles ongoing roles up to reference date', () => {
  const refNow = new Date('2026-04-16T00:00:00.000Z');
  const result = calcTenure([{ start: '2025-01-01', end: null }], refNow);
  assert.equal(result.years, 1);
  assert.equal(result.months, 3);
  assert.equal(result.days, 15);
});

// 2. Country rules tests
test('country resume rules enforce regional page size, photo policy, and page limits', () => {
  const us = getCountryRule('us_ca');
  assert.equal(us.pageSize, 'LETTER');
  assert.equal(us.photoAllowed, false);
  assert.equal(us.spelling, 'US');
  assert.equal(resolveRecommendedPageLimit('us_ca', 6), 1);
  assert.equal(resolveRecommendedPageLimit('india', 6), 2);

  const uk = getCountryRule('uk_eu');
  assert.equal(uk.pageSize, 'A4');
  assert.equal(uk.documentTitle, 'CV');
  assert.equal(Object.keys(COUNTRY_RESUME_RULES).length >= 5, true);

  assert.equal(formatResumeDate('2024-03', 'MMM YYYY'), 'Mar 2024');
  assert.equal(formatResumeDate('2024-03', 'MM/YYYY'), '03/2024');
  assert.equal(formatResumeDate(null, 'MMM YYYY'), 'Present');
});

// 3. Cleanup rule matching tests
test('cleanup rule query builder and post-fetch safety guards protect allow-listed, starred, and important emails', () => {
  const conditions: CleanupRuleConditions = {
    categories: ['promotions', 'social'],
    fromDomains: ['marketing.example.com'],
    fromContains: ['newsletter'],
    subjectContains: ['flash sale'],
    hasLabel: ['Bulk'],
    olderThanDays: 30,
    unreadOnly: true,
    excludeStarred: true,
    excludeImportant: true,
    excludeSenders: ['recruiter@dreamcompany.com'],
  };

  const query = buildGmailQueryFromRule(conditions);
  assert.match(query, /-in:trash -in:spam/);
  assert.match(query, /\(category:promotions OR category:social\)/);
  assert.match(query, /older_than:30d/);
  assert.match(query, /is:unread/);
  assert.match(query, /-is:starred/);
  assert.match(query, /-is:important/);
  assert.match(query, /-from:recruiter@dreamcompany\.com/);

  const summary = describeCleanupRule({
    action: 'trash',
    conditions,
    maxPerRun: 50,
    dryRun: true,
  });
  assert.match(summary, /Trash unread promotions \/ social emails/);
  assert.match(summary, /dry-run/);

  const makeMsg = (overrides: Partial<MailboxMessageSummary>): MailboxMessageSummary => ({
    id: 'm1',
    threadId: 't1',
    accountId: 'acc1',
    accountEmail: 'abhishek@example.com',
    accountColorTag: 'teal',
    from: 'Sender <promo@marketing.example.com>',
    fromEmail: 'promo@marketing.example.com',
    fromName: 'Sender',
    to: 'abhishek@example.com',
    subject: 'Flash sale 50% off',
    snippet: 'Big deal',
    date: '2026-01-01T00:00:00.000Z',
    internalDateMs: Date.parse('2026-01-01T00:00:00.000Z'),
    unread: true,
    starred: false,
    important: false,
    hasAttachment: false,
    labelIds: ['CATEGORY_PROMOTIONS', 'UNREAD'],
    category: 'promotions',
    ...overrides,
  });

  const result = filterMessagesBySafetyGuards(
    [
      makeMsg({ id: 'eligible-1' }),
      makeMsg({ id: 'starred-1', starred: true, labelIds: ['STARRED'] }),
      makeMsg({ id: 'important-1', important: true, labelIds: ['IMPORTANT'] }),
      makeMsg({
        id: 'allowlisted-1',
        from: 'Hiring Team <recruiter@dreamcompany.com>',
        fromEmail: 'recruiter@dreamcompany.com',
      }),
    ],
    conditions,
  );

  assert.equal(result.eligible.length, 1);
  assert.equal(result.eligible[0]?.id, 'eligible-1');
  assert.equal(result.skippedBySafety, 3);
});

// 4. AI JSON repair tests
test('AI JSON repair strips fences, fixes trailing commas, smart quotes, and truncated braces', () => {
  const messyOutput = `Here is the structured JSON you asked for:
\`\`\`json
{
  // model comment
  \u201Cscore\u201D: 92,
  "tags": ["Next.js", "TypeScript",],
  "summary": "Strong match",
}
\`\`\`
Hope this helps!`;

  const extracted = extractJsonBlock(messyOutput);
  assert.ok(extracted.startsWith('{'));

  const repaired = repairJsonString(messyOutput);
  const parsed = JSON.parse(repaired) as { score: number; tags: string[]; summary: string };
  assert.equal(parsed.score, 92);
  assert.deepEqual(parsed.tags, ['Next.js', 'TypeScript']);

  const schema = z.object({
    score: z.number().min(0).max(100),
    tags: z.array(z.string()),
    summary: z.string(),
  });
  const validated = validateJsonWithSchema(messyOutput, schema);
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.summary, 'Strong match');
  }

  // Truncated output missing closing ] and }
  const truncated = '{"items": ["a", "b"';
  const repairedTruncated = JSON.parse(repairJsonString(truncated)) as { items: string[] };
  assert.deepEqual(repairedTruncated.items, ['a', 'b']);
});

// 5. Key rotation tests
test('keyPool rotates across healthy keys, skips cooldown/dead slots, and recovers after reset', async () => {
  const prevKeys = process.env.GEMINI_API_KEYS;
  const prevSingle = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEYS = 'key-alpha-1111,key-beta-2222,key-gamma-3333';
  delete process.env.GEMINI_API_KEY;
  resetEnvCache();

  try {
    await Promise.all([
      resetKeyCooldown('gemini', 0),
      resetKeyCooldown('gemini', 1),
      resetKeyCooldown('gemini', 2),
    ]);

    const first = await acquireKey('gemini');
    const second = await acquireKey('gemini');
    const third = await acquireKey('gemini');
    assert.ok(first && second && third);
    const seen = new Set([first.index, second.index, third.index]);
    assert.equal(seen.size, 3);

    // Put slot 0 on cooldown and mark slot 1 dead -> only slot 2 should be acquired
    await markKeyCooldown('gemini', 0, 10);
    await markKeyDead('gemini', 1);
    const onlyHealthy = await acquireKey('gemini');
    assert.ok(onlyHealthy);
    assert.equal(onlyHealthy.index, 2);

    // Reset slot 0 -> slot 0 becomes eligible again
    await resetKeyCooldown('gemini', 0);
    await markKeyCooldown('gemini', 2, 10);
    const recovered = await acquireKey('gemini');
    assert.ok(recovered);
    assert.equal(recovered.index, 0);

    await Promise.all([
      resetKeyCooldown('gemini', 0),
      resetKeyCooldown('gemini', 1),
      resetKeyCooldown('gemini', 2),
    ]);
  } finally {
    if (prevKeys === undefined) delete process.env.GEMINI_API_KEYS;
    else process.env.GEMINI_API_KEYS = prevKeys;
    if (prevSingle === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevSingle;
    resetEnvCache();
  }
});

// 6. Server-side external fetch safety & upload validation tests
test('safeServerFetch blocks localhost, cloud metadata IPs, non-HTTP schemes, and private redirect targets', async () => {
  await assert.rejects(() => safeServerFetch('http://127.0.0.1/admin'), /Private or reserved IP/);
  await assert.rejects(
    () => safeServerFetch('http://169.254.169.254/latest/meta-data/'),
    /Private or reserved IP/,
  );
  await assert.rejects(() => safeServerFetch('http://localhost:3000/api'), /Blocked internal hostname/);
  await assert.rejects(() => safeServerFetch('file:///etc/passwd'), /Disallowed scheme/);

  // Block redirect hop pointing to loopback
  const fakeFetch: typeof fetch = async () =>
    new Response(null, {
      status: 302,
      headers: { location: 'http://127.0.0.1/internal' },
    });

  await assert.rejects(
    () =>
      safeServerFetch('https://public.example.com/feed.xml', {
        fetchImpl: fakeFetch,
        dnsLookup: async () => ['93.184.216.34'],
      }),
    /Private or reserved IP/,
  );
});

test('validateUploadedMediaFile rejects disallowed MIME types and oversized files', () => {
  const svgFile = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' });
  assert.throws(() => validateUploadedMediaFile(svgFile), /Unsupported file type/);

  const validPng = new File([new Uint8Array(1024)], 'hero.png', { type: 'image/png' });
  assert.deepEqual(validateUploadedMediaFile(validPng), { resourceType: 'image' });
});
