import assert from 'node:assert/strict';
import { calcTenure, mergeTenurePeriods } from '@/lib/career-clock';
import { aboutSchema, careerClockSchema } from '@/lib/validators/about';
import aboutSample from '@/data/samples/about.json';
import careerClockSample from '@/data/samples/career-clock.json';

/**
 * Unit tests for pure Career Clock math (`calcTenure`, `mergeTenurePeriods`)
 * and About / CareerClock Zod schemas.
 * Run with: npx tsx src/lib/__tests__/career-clock.test.ts
 */
function runCareerClockTests(): void {
  // 1. Overlapping periods are merged and counted once (not double-counted)
  const overlapResult = calcTenure(
    [
      { start: '2022-01-01T00:00:00.000Z', end: '2023-06-01T00:00:00.000Z' },
      { start: '2023-01-01T00:00:00.000Z', end: '2024-01-01T00:00:00.000Z' },
    ],
    new Date('2025-01-01T00:00:00.000Z'),
  );
  assert.equal(overlapResult.years, 2);
  assert.equal(overlapResult.months, 0);
  assert.equal(overlapResult.days, 0);
  assert.equal(overlapResult.hours, 0);
  assert.equal(overlapResult.periodCount, 2);

  // 2. Gaps between periods are excluded
  const gapMerged = mergeTenurePeriods(
    [
      { start: '2022-01-01T00:00:00.000Z', end: '2022-07-01T00:00:00.000Z' },
      { start: '2023-01-01T00:00:00.000Z', end: '2023-07-01T00:00:00.000Z' },
    ],
    new Date('2025-01-01T00:00:00.000Z'),
  );
  assert.equal(gapMerged.merged.length, 2);
  const gapTenure = calcTenure(
    [
      { start: '2022-01-01T00:00:00.000Z', end: '2022-07-01T00:00:00.000Z' }, // 181 days
      { start: '2023-01-01T00:00:00.000Z', end: '2023-07-01T00:00:00.000Z' }, // 181 days -> 362 days total
    ],
    new Date('2025-01-01T00:00:00.000Z'),
  );
  assert.equal(gapTenure.years, 0);
  assert.equal(gapTenure.months, 11);
  assert.ok(gapTenure.days >= 27 && gapTenure.days <= 30);

  // 3. Current ongoing period (end = null) resolves accurately against `now`
  const ongoing = calcTenure(
    [{ start: '2024-11-01T00:00:00.000Z', end: null }],
    new Date('2026-11-23T14:30:45.000Z'),
  );
  assert.equal(ongoing.years, 2);
  assert.equal(ongoing.months, 0);
  assert.equal(ongoing.days, 22);
  assert.equal(ongoing.hours, 14);
  assert.equal(ongoing.minutes, 30);
  assert.equal(ongoing.seconds, 45);
  assert.ok(ongoing.yearProgress > 0.05 && ongoing.yearProgress < 0.08);

  // 4. Leap year handling: Feb 28 -> Mar 1 in 2024 (leap year = 2 days) vs 2023 (non-leap = 1 day)
  const leapFeb = calcTenure(
    [{ start: '2024-02-28T00:00:00.000Z', end: '2024-03-01T00:00:00.000Z' }],
    new Date('2024-03-01T00:00:00.000Z'),
  );
  assert.equal(leapFeb.years, 0);
  assert.equal(leapFeb.months, 0);
  assert.equal(leapFeb.days, 2);

  const nonLeapFeb = calcTenure(
    [{ start: '2023-02-28T00:00:00.000Z', end: '2023-03-01T00:00:00.000Z' }],
    new Date('2023-03-01T00:00:00.000Z'),
  );
  assert.equal(nonLeapFeb.years, 0);
  assert.equal(nonLeapFeb.months, 0);
  assert.equal(nonLeapFeb.days, 1);

  // 5. Multi-month & day borrow logic: Jan 31 -> Mar 1 in leap year 2024 (30 days) vs 2023 (29 days)
  const leapBorrow = calcTenure(
    [{ start: '2024-01-31T00:00:00.000Z', end: '2024-03-01T00:00:00.000Z' }],
    new Date('2024-03-01T00:00:00.000Z'),
  );
  assert.equal(leapBorrow.months, 0);
  assert.equal(leapBorrow.days, 30);

  const nonLeapBorrow = calcTenure(
    [{ start: '2023-01-31T00:00:00.000Z', end: '2023-03-01T00:00:00.000Z' }],
    new Date('2023-03-01T00:00:00.000Z'),
  );
  assert.equal(nonLeapBorrow.months, 0);
  assert.equal(nonLeapBorrow.days, 29);

  // 6. Full borrow cascade across year, month, day, hour, minute, second boundaries
  const cascade = calcTenure(
    [{ start: '2023-12-31T23:59:59.000Z', end: '2025-01-01T00:00:00.000Z' }],
    new Date('2025-01-01T00:00:00.000Z'),
  );
  assert.equal(cascade.years, 1);
  assert.equal(cascade.months, 0);
  assert.equal(cascade.days, 0);
  assert.equal(cascade.hours, 0);
  assert.equal(cascade.minutes, 0);
  assert.equal(cascade.seconds, 1);

  const borrowBeforeAnniversary = calcTenure(
    [{ start: '2023-05-20T18:45:30.000Z', end: '2024-05-20T18:45:29.000Z' }],
    new Date('2024-05-20T18:45:29.000Z'),
  );
  assert.equal(borrowBeforeAnniversary.years, 0);
  assert.equal(borrowBeforeAnniversary.months, 11);
  assert.equal(borrowBeforeAnniversary.days, 29);
  assert.equal(borrowBeforeAnniversary.hours, 23);
  assert.equal(borrowBeforeAnniversary.minutes, 59);
  assert.equal(borrowBeforeAnniversary.seconds, 59);
  assert.ok(borrowBeforeAnniversary.yearProgress > 0.999);

  // 7. Sample JSON files validate cleanly against Zod schemas
  const parsedAbout = aboutSchema.parse(aboutSample);
  assert.equal(parsedAbout.strengths.length, 4);

  const parsedClock = careerClockSchema.parse(careerClockSample);
  assert.equal(parsedClock.periods.length, 4);
  const relevantOnly = parsedClock.periods.filter((p) => p.relevant);
  assert.equal(relevantOnly.length, 3);

  const totalSample = calcTenure(parsedClock.periods, new Date('2026-11-23T00:00:00.000Z'));
  const relSample = calcTenure(relevantOnly, new Date('2026-11-23T00:00:00.000Z'));
  assert.ok(totalSample.totalMs > relSample.totalMs);

  process.stdout.write('All Career Clock & About unit tests passed (7/7).\n');
}

runCareerClockTests();
