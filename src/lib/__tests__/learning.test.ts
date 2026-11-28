import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLearningHeatmap,
  computeLearningStreaks,
  computeNextSpacedReview,
  getIstDateKey,
  normalizeTopicTitle,
  sanitizeExternalResourceUrl,
} from '@/lib/learning/spaced-repetition';
import { dailyMixSchema, updateLearningSettingsSchema } from '@/lib/validators/learning';
import { renderEmailBundle } from '@/lib/emails/render';

describe('Learning Coach — Spaced Repetition & Analytics', () => {
  it('advances spaced repetition intervals across 3 -> 7 -> 21 days and masters after stage 3', () => {
    const base = new Date('2026-05-01T00:00:00Z');

    const s0 = computeNextSpacedReview(0, base);
    assert.equal(s0.nextReviewStage, 1);
    assert.equal(s0.nextReviewAt?.toISOString().slice(0, 10), '2026-05-04');

    const s1 = computeNextSpacedReview(1, base);
    assert.equal(s1.nextReviewStage, 2);
    assert.equal(s1.nextReviewAt?.toISOString().slice(0, 10), '2026-05-08');

    const s2 = computeNextSpacedReview(2, base);
    assert.equal(s2.nextReviewStage, 3);
    assert.equal(s2.nextReviewAt?.toISOString().slice(0, 10), '2026-05-22');

    const s3 = computeNextSpacedReview(3, base);
    assert.equal(s3.nextReviewStage, 4);
    assert.equal(s3.nextReviewAt, null);
  });

  it('computes current and longest streaks accurately across today, yesterday, and gaps', () => {
    const endingToday = computeLearningStreaks(
      ['2026-05-01', '2026-05-02', '2026-05-04', '2026-05-05', '2026-05-06'],
      '2026-05-06',
    );
    assert.equal(endingToday.currentStreak, 3);
    assert.equal(endingToday.longestStreak, 3);

    // Still preserves streak when yesterday was completed even if today is not yet done
    const endingYesterday = computeLearningStreaks(
      ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05'],
      '2026-05-06',
    );
    assert.equal(endingYesterday.currentStreak, 5);
    assert.equal(endingYesterday.longestStreak, 5);

    // Resets current streak when a full day was missed
    const broken = computeLearningStreaks(
      ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04'],
      '2026-05-06',
    );
    assert.equal(broken.currentStreak, 0);
    assert.equal(broken.longestStreak, 4);
  });

  it('builds a 12-week (84-day) heatmap with intensity buckets 0..4', () => {
    const map = buildLearningHeatmap(
      [
        '2026-05-06',
        '2026-05-06',
        '2026-05-06',
        '2026-05-06',
        '2026-05-06',
        '2026-05-05',
        '2026-05-04',
        '2026-05-04',
      ],
      84,
      '2026-05-06',
    );

    assert.equal(map.length, 84);
    assert.equal(map[map.length - 1]?.dateKey, '2026-05-06');
    assert.equal(map[map.length - 1]?.count, 5);
    assert.equal(map[map.length - 1]?.level, 4);
    assert.equal(map[map.length - 2]?.count, 1);
    assert.equal(map[map.length - 2]?.level, 1);
    assert.equal(map[map.length - 3]?.count, 2);
    assert.equal(map[map.length - 3]?.level, 2);
    assert.equal(map[0]?.level, 0);
  });

  it('formats IST date keys and normalizes topic titles for deduplication', () => {
    // 2026-05-01 20:00 UTC is 2026-05-02 01:30 IST
    const utcLate = new Date('2026-05-01T20:00:00Z');
    assert.equal(getIstDateKey(utcLate), '2026-05-02');

    assert.equal(
      normalizeTopicTitle('  Redis: Streams vs. Pub/Sub!  '),
      'redis streams vs pub sub',
    );
  });

  it('sanitizes external resource URLs and blocks unsafe schemes', () => {
    assert.equal(
      sanitizeExternalResourceUrl('https://nextjs.org/docs/app'),
      'https://nextjs.org/docs/app',
    );
    assert.equal(sanitizeExternalResourceUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeExternalResourceUrl('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(sanitizeExternalResourceUrl('not-a-valid-url'), '');
  });

  it('validates daily topic mix bounds via Zod', () => {
    const valid = dailyMixSchema.safeParse({
      currentStack: 2,
      systemDesign: 1,
      emergingTech: 1,
      targetCompany: 1,
    });
    assert.equal(valid.success, true);

    const zeroTotal = dailyMixSchema.safeParse({
      currentStack: 0,
      systemDesign: 0,
      emergingTech: 0,
      targetCompany: 0,
    });
    assert.equal(zeroTotal.success, false);

    const tooMany = dailyMixSchema.safeParse({
      currentStack: 5,
      systemDesign: 4,
      emergingTech: 0,
      targetCompany: 0,
    });
    assert.equal(tooMany.success, false);

    const settingsValid = updateLearningSettingsSchema.safeParse({
      weeklyGoal: 12,
      weeklyDigestEnabled: true,
      digestEmail: 'abhishek@example.com',
    });
    assert.equal(settingsValid.success, true);
  });

  it('renders the learning-weekly-digest EJS bundle with HTML escaping and plain text', () => {
    const bundle = renderEmailBundle('learning-weekly-digest', {
      siteUrl: 'https://abhishekgarg.dev',
      weekLabel: 'May 1 – May 7, 2026',
      streakDays: 6,
      completedThisWeek: 11,
      weeklyGoal: 10,
      averageQuizScore: 88,
      dueForReviewCount: 2,
      completedTopics: [
        {
          title: 'Token Bucket <script>alert(1)</script>',
          domain: 'System Design',
          quizScore: 92,
        },
      ],
      weakTopics: [{ title: 'Consistent Hashing', domain: 'Databases' }],
      adminLearningUrl: 'https://abhishekgarg.dev/admin/learning',
    });

    assert.ok(bundle.html.includes('May 1'));
    assert.ok(bundle.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!bundle.html.includes('<script>alert(1)</script>'));
    assert.ok(bundle.text.includes('Streak: 6 days'));
    assert.ok(bundle.text.includes('Weekly Goal: 11/10'));
  });
});
