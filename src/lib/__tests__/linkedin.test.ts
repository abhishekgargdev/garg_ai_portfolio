import assert from 'node:assert/strict';
import test from 'node:test';
import { LINKEDIN_CONNECTION_NOTE_MAX_CHARS, LINKEDIN_MAX_POST_CHARS } from '@/constants/linkedin';
import {
  decryptSecret,
  encryptSecret,
  isSafePublicHttpsUrl,
  signOAuthState,
  verifyOAuthState,
} from '@/lib/crypto';
import {
  computeIdeaUrlHash,
  deduplicateContentIdeas,
} from '@/lib/linkedin/sources';
import { getBuiltinUpcomingCelebrations } from '@/lib/linkedin/sources/celebrations';
import { parseRssXml } from '@/lib/linkedin/sources/rss';
import {
  generateLinkedinPostSchema,
  linkedinPostCreateSchema,
  targetCreateSchema,
} from '@/lib/validators/linkedin';
import {
  computeTokenExpiryInfo,
  formatLinkedinPostText,
} from '@/services/linkedin.service';
import { enforceConnectionNoteLimit, targetService } from '@/services/target.service';
import { resetEnvCache } from '@/config/env';

test('AES-256-GCM encryptSecret / decryptSecret round-trips access tokens', () => {
  const original = 'AQV-linkedin-sample-oauth-token-1234567890';
  const encrypted = encryptSecret(original);
  assert.notEqual(encrypted, original);
  assert.equal(encrypted.split('.').length, 3);
  assert.equal(decryptSecret(encrypted), original);
});

test('HMAC OAuth state signs and verifies payload and rejects tampering', () => {
  const state = signOAuthState({
    email: 'admin@abhishekgarg.dev',
    redirectUri: 'https://example.com/api/admin/linkedin/callback',
  });
  const verified = verifyOAuthState(state);
  assert.equal(verified.email, 'admin@abhishekgarg.dev');
  assert.equal(verified.redirectUri, 'https://example.com/api/admin/linkedin/callback');

  assert.throws(() => verifyOAuthState(`${state}tampered`));
});

test('SSRF URL guard allows public HTTPS and blocks localhost/private IPs', () => {
  assert.equal(isSafePublicHttpsUrl('https://techcrunch.com/feed/'), true);
  assert.equal(isSafePublicHttpsUrl('http://techcrunch.com/feed/'), false);
  assert.equal(isSafePublicHttpsUrl('https://localhost:3000/secret'), false);
  assert.equal(isSafePublicHttpsUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafePublicHttpsUrl('https://192.168.1.5/rss.xml'), false);
});

test('parseRssXml extracts RSS 2.0 and Atom entries cleanly', () => {
  const rss = `<?xml version="1.0"?>
  <rss><channel>
    <item>
      <title><![CDATA[Next.js & TypeScript Production Patterns]]></title>
      <link>https://example.com/posts/nextjs</link>
      <description><![CDATA[<p>Practical caching &amp; streaming lessons.</p>]]></description>
      <pubDate>Tue, 24 Nov 2026 08:00:00 GMT</pubDate>
    </item>
  </channel></rss>`;

  const items = parseRssXml(rss, 5);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Next.js & TypeScript Production Patterns');
  assert.equal(items[0].url, 'https://example.com/posts/nextjs');
  assert.match(items[0].summary, /Practical caching & streaming lessons/);
});

test('getBuiltinUpcomingCelebrations returns Indian & tech days inside 14-day window', () => {
  // Sep 10 should catch Programmers Day (Sep 13) & Engineers Day (Sep 15)
  const sep10 = new Date('2026-09-10T00:00:00Z');
  const upcoming = getBuiltinUpcomingCelebrations(14, sep10);
  const ids = upcoming.map((d) => d.id);
  assert.ok(ids.includes('programmers-day'));
  assert.ok(ids.includes('engineers-day'));
});

test('computeIdeaUrlHash strips UTM params and deduplicateContentIdeas keeps highest score', () => {
  const a = computeIdeaUrlHash('https://example.com/news/1/?utm_source=hn&utm_medium=web');
  const b = computeIdeaUrlHash('https://example.com/news/1');
  assert.equal(a, b);

  const deduped = deduplicateContentIdeas([
    {
      sourceType: 'tech-news',
      sourceLabel: 'HN',
      title: 'Story A',
      url: 'https://example.com/news/1?utm_source=hn',
      summary: 'Lower score',
      publishedAt: new Date().toISOString(),
      score: 70,
    },
    {
      sourceType: 'top-news',
      sourceLabel: 'Gemini',
      title: 'Story A (Better)',
      url: 'https://example.com/news/1',
      summary: 'Higher score',
      publishedAt: new Date().toISOString(),
      score: 92,
    },
  ]);

  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].score, 92);
});

test('formatLinkedinPostText enforces <= 3000 chars and <= 5 hashtags', () => {
  const longBody = 'A'.repeat(3100);
  const formatted = formatLinkedinPostText(longBody, [
    'AI',
    '#NextJS',
    'TypeScript',
    'NodeJS',
    'LLM',
    'ExtraTagShouldDrop',
  ]);
  assert.ok(formatted.length <= LINKEDIN_MAX_POST_CHARS);
  const tagMatches = formatted.match(/#[A-Za-z0-9_]+/g) ?? [];
  assert.equal(tagMatches.length, 5);
});

test('enforceConnectionNoteLimit keeps outreach notes strictly under 300 chars', () => {
  const verbose = 'Hi Alex, '.repeat(60);
  const trimmed = enforceConnectionNoteLimit(verbose);
  assert.ok(trimmed.length < LINKEDIN_CONNECTION_NOTE_MAX_CHARS);
});

test('computeTokenExpiryInfo flags tokens expiring within 14 days', () => {
  const inFiveDays = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
  const info = computeTokenExpiryInfo(inFiveDays);
  assert.equal(info.expiringSoon, true);
  assert.equal(info.expired, false);
  assert.ok((info.daysUntilExpiry ?? 0) <= 6);
});

test('LinkedIn & Target Zod schemas validate payloads and reject invalid inputs', () => {
  assert.equal(generateLinkedinPostSchema.safeParse({ customTopic: '' }).success, false);
  assert.equal(
    generateLinkedinPostSchema.safeParse({
      customTopic: 'Structured outputs with Gemini',
      hashtagCount: 4,
    }).success,
    true,
  );
  assert.equal(
    linkedinPostCreateSchema.safeParse({
      title: 'Test Post',
      body: 'A realistic engineering takeaway for LinkedIn.',
      hashtags: ['a', 'b', 'c', 'd', 'e', 'f'],
    }).success,
    false,
  );
  assert.equal(
    targetCreateSchema.safeParse({
      company: 'Stripe',
      rssFeeds: ['http://insecure.local/feed'],
    }).success,
    false,
  );
});

test('targetService.importTargets validates batches, skips duplicates, and inserts multiple companies', async () => {
  const prevMongo = process.env.MONGODB_URI;
  process.env.MONGODB_URI = '';
  resetEnvCache();
  const actor = {
    email: 'admin@abhishekgarg.dev',
    ipHash: 'test-ip',
    userAgent: 'unit-test',
  };

  try {
    const uniqueNameA = `BulkTargetA-${Date.now()}`;
    const uniqueNameB = `BulkTargetB-${Date.now()}`;

    const badDryRun = await targetService.importTargets(
      {
        items: [
          { company: uniqueNameA, priority: 'high' },
          { company: '', rssFeeds: ['http://bad.local/rss'] },
        ],
        dryRun: true,
      },
      actor,
    );
    assert.equal(badDryRun.committed, false);
    assert.equal(badDryRun.invalidCount, 1);
    assert.equal(badDryRun.errors[0]?.rowIndex, 2);

    const committed = await targetService.importTargets(
      {
        items: [
          { company: uniqueNameA, priority: 'high', status: 'watching' },
          { company: uniqueNameB, priority: 'medium', status: 'applied' },
          { company: uniqueNameA, priority: 'low' }, // intra-batch duplicate
        ],
        skipDuplicates: true,
        dryRun: false,
      },
      actor,
    );
    assert.equal(committed.committed, true);
    assert.equal(committed.createdCount, 2);
    assert.equal(committed.skippedDuplicates, 1);
    assert.equal(committed.errors.length, 0);
  } finally {
    process.env.MONGODB_URI = prevMongo;
    resetEnvCache();
  }
});
