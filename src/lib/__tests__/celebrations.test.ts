import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateRollingOccurrences,
  isCelebrationOccurrencePostable,
  isLeapYear,
  resolveDayOfYear,
  resolveFixed,
  resolveNthWeekday,
  resolveObservanceDates,
  resolveOffset,
  shouldVerifyOccurrence,
} from '@/lib/celebrations/dates';
import {
  evaluateVerificationConsensus,
  pageTextConfirmsCelebrationDate,
} from '@/services/celebrationVerify.service';
import type { CelebrationVerificationSource } from '@/types/celebrations';

describe('Celebration Date Engine (deterministic rules)', () => {
  it('computes Programmers Day (256th day) accurately across leap and common years', () => {
    assert.equal(isLeapYear(2024), true);
    assert.equal(isLeapYear(2025), false);
    assert.equal(isLeapYear(2026), false);
    assert.equal(isLeapYear(2028), true);

    assert.equal(resolveDayOfYear(2024, 256), '2024-09-12');
    assert.equal(resolveDayOfYear(2025, 256), '2025-09-13');
    assert.equal(resolveDayOfYear(2026, 256), '2026-09-13');
    assert.equal(resolveDayOfYear(2028, 256), '2028-09-12');
  });

  it('computes Ada Lovelace Day (second Tuesday of October) accurately', () => {
    // 2025: Oct 1 is Wednesday -> 1st Tuesday Oct 7 -> 2nd Tuesday Oct 14
    assert.equal(resolveNthWeekday(2025, 10, 2, 2), '2025-10-14');
    // 2026: Oct 1 is Thursday -> 1st Tuesday Oct 6 -> 2nd Tuesday Oct 13
    assert.equal(resolveNthWeekday(2026, 10, 2, 2), '2026-10-13');
    // 2027: Oct 1 is Friday -> 1st Tuesday Oct 5 -> 2nd Tuesday Oct 12
    assert.equal(resolveNthWeekday(2027, 10, 2, 2), '2027-10-12');
  });

  it('computes fixed dates and clamps Feb 29 safely in non-leap years', () => {
    assert.equal(resolveFixed(2026, 1, 26), '2026-01-26');
    assert.equal(resolveFixed(2026, 8, 15), '2026-08-15');
    assert.equal(resolveFixed(2026, 2, 29), '2026-02-28');
    assert.equal(resolveFixed(2028, 2, 29), '2028-02-29');
  });

  it('computes sub-observance offsets (Holi 2026 -> Holika Dahan -1 day)', () => {
    const holi2026 = '2026-03-04';
    assert.equal(resolveOffset(holi2026, -1), '2026-03-03');
    const observances = resolveObservanceDates(holi2026, [
      { label: 'Holika Dahan', offsetDays: -1 },
    ]);
    assert.deepEqual(observances, [{ label: 'Holika Dahan', date: '2026-03-03' }]);
  });

  it('generates rolling deterministic occurrences including offset-from dependencies', () => {
    const seeds = generateRollingOccurrences(
      [
        {
          key: 'republic-day',
          kind: 'fixed',
          fixed: { month: 1, day: 26 },
          observances: [],
        },
        {
          key: 'programmers-day',
          kind: 'computed',
          rule: { type: 'day-of-year', dayOfYear: 256 },
          observances: [],
        },
        {
          key: 'programmers-eve',
          kind: 'computed',
          rule: { type: 'offset-from', baseKey: 'programmers-day', offsetDays: -1 },
          observances: [],
        },
        {
          key: 'holi',
          kind: 'variable',
          observances: [{ label: 'Holika Dahan', offsetDays: -1 }],
        },
      ],
      new Date('2026-02-01T00:00:00Z'),
      1,
    );

    const byKeyYear = new Map(seeds.map((s) => [`${s.celebrationKey}:${s.year}`, s.date]));
    assert.equal(byKeyYear.get('republic-day:2026'), '2026-01-26');
    assert.equal(byKeyYear.get('programmers-day:2026'), '2026-09-13');
    assert.equal(byKeyYear.get('programmers-eve:2026'), '2026-09-12');
    assert.equal(byKeyYear.has('holi:2026'), false); // Variable must not be auto-guessed
  });
});

describe('Celebration Verification Consensus & Postable Guard', () => {
  it('marks verified only when >=2 independent domains agree with zero conflict', () => {
    const sources: CelebrationVerificationSource[] = [
      {
        url: 'https://www.drikpanchang.com/festivals/holi/holi-date-time.html',
        domain: 'drikpanchang.com',
        titleSnippet: 'Holi 2026 on March 4, 2026',
        dateFound: '2026-03-04',
        checkedAt: '2026-01-10T00:00:00Z',
      },
      {
        url: 'https://www.timeanddate.com/holidays/india/holi',
        domain: 'timeanddate.com',
        titleSnippet: 'Holi in India 2026: Wednesday, 4 March 2026',
        dateFound: '2026-03-04',
        checkedAt: '2026-01-10T00:00:00Z',
      },
    ];

    const result = evaluateVerificationConsensus({
      proposedDate: '2026-03-04',
      verifiedSources: sources,
      notes: 'Consistent across New Delhi Panchang.',
      year: 2026,
    });

    assert.equal(result.status, 'verified');
    assert.equal(result.resolvedDate, '2026-03-04');
    assert.equal(result.agreeingDomains, 2);
    assert.ok(result.confidence >= 0.85);
  });

  it('marks needs_review when sources disagree or only a single domain confirms', () => {
    const conflicting: CelebrationVerificationSource[] = [
      {
        url: 'https://www.drikpanchang.com/diwali',
        domain: 'drikpanchang.com',
        titleSnippet: 'Diwali on Nov 8, 2026',
        dateFound: '2026-11-08',
        checkedAt: '2026-09-01T00:00:00Z',
      },
      {
        url: 'https://www.timeanddate.com/holidays/india/diwali',
        domain: 'timeanddate.com',
        titleSnippet: 'Diwali on Nov 9, 2026',
        dateFound: '2026-11-09',
        checkedAt: '2026-09-01T00:00:00Z',
      },
    ];

    const conflictResult = evaluateVerificationConsensus({
      proposedDate: '2026-11-08',
      verifiedSources: conflicting,
      notes: '',
      year: 2026,
    });
    assert.equal(conflictResult.status, 'needs_review');
    assert.equal(conflictResult.disagreeingDomains, 1);

    const singleSourceResult = evaluateVerificationConsensus({
      proposedDate: '2026-03-04',
      verifiedSources: [conflicting[0]],
      notes: '',
      year: 2026,
    });
    assert.equal(singleSourceResult.status, 'needs_review');
  });

  it('confirms date text matching on fetched public pages', () => {
    assert.equal(
      pageTextConfirmsCelebrationDate(
        'Rangwali Holi in 2026 will be celebrated on March 4, 2026 in New Delhi.',
        '2026-03-04',
        'Holi',
        ['Rangwali Holi'],
      ),
      true,
    );
    assert.equal(
      pageTextConfirmsCelebrationDate(
        'Holi 2025 was celebrated on March 14, 2025.',
        '2026-03-04',
        'Holi',
      ),
      false,
    );
  });

  it('blocks variable celebrations from LinkedIn publishing unless verified or manual_override', () => {
    assert.deepEqual(
      isCelebrationOccurrencePostable({ kind: 'variable' }, { status: 'unverified' }),
      { allowed: false, reason: 'date not verified' },
    );
    assert.deepEqual(
      isCelebrationOccurrencePostable({ kind: 'variable' }, { status: 'needs_review' }),
      { allowed: false, reason: 'date not verified' },
    );
    assert.deepEqual(
      isCelebrationOccurrencePostable({ kind: 'variable' }, { status: 'verified' }),
      { allowed: true },
    );
    assert.deepEqual(
      isCelebrationOccurrencePostable({ kind: 'variable' }, { status: 'manual_override' }),
      { allowed: true },
    );
    assert.deepEqual(
      isCelebrationOccurrencePostable({ kind: 'computed' }, { status: 'computed' }),
      { allowed: true },
    );
  });

  it('schedules variable verification checkpoints at 120d, 30d, 7d, and 1d (for eve/both)', () => {
    const day = {
      kind: 'variable' as const,
      active: true,
      postPolicy: { postOn: 'both' as const, leadDays: 7, tone: 'warm', avoidTopics: [] },
    };

    // Unverified within 120d -> due
    const check1 = shouldVerifyOccurrence(
      day,
      { date: '2026-03-04', status: 'unverified', verifiedAt: null, lockedByAdmin: false },
      '2026-01-15',
    );
    assert.equal(check1.due, true);

    // Verified at 100d out, now crossed 30d window -> due again
    const check2 = shouldVerifyOccurrence(
      day,
      {
        date: '2026-03-04',
        status: 'verified',
        verifiedAt: '2025-11-24T06:00:00Z',
        lockedByAdmin: false,
      },
      '2026-02-05',
    );
    assert.equal(check2.due, true);

    // Already verified today -> not due
    const check3 = shouldVerifyOccurrence(
      day,
      {
        date: '2026-03-04',
        status: 'verified',
        verifiedAt: '2026-02-05T06:00:00Z',
        lockedByAdmin: false,
      },
      '2026-02-05',
    );
    assert.equal(check3.due, false);
  });
});
