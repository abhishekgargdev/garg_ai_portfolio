import assert from 'node:assert/strict';
import sampleAchievementsRaw from '@/data/samples/achievements.json';
import sampleCertificationsRaw from '@/data/samples/certifications.json';
import sampleEducationRaw from '@/data/samples/education.json';
import sampleExperienceRaw from '@/data/samples/experience.json';
import sampleTestimonialsRaw from '@/data/samples/testimonials.json';
import {
  filterAndSortCertifications,
  formatDateRange,
  formatExperienceDuration,
  getInitials,
  getUniqueIssuers,
  parseMetricForCountUp,
  sortTestimonials,
} from '@/lib/credentials';
import {
  achievementItemSchema,
  certificationItemSchema,
  educationItemSchema,
  experienceItemSchema,
  testimonialItemSchema,
} from '@/lib/validators/credentials';

let passed = 0;

function test(name: string, fn: () => void) {
  fn();
  passed += 1;
}

test('all 5 sample JSON datasets validate strictly against Zod schemas', () => {
  assert.ok(sampleExperienceRaw.length >= 3);
  for (const item of sampleExperienceRaw) {
    assert.equal(experienceItemSchema.safeParse(item).success, true);
  }
  assert.ok(sampleEducationRaw.length >= 1);
  for (const item of sampleEducationRaw) {
    assert.equal(educationItemSchema.safeParse(item).success, true);
  }
  assert.ok(sampleCertificationsRaw.length >= 3);
  for (const item of sampleCertificationsRaw) {
    assert.equal(certificationItemSchema.safeParse(item).success, true);
  }
  assert.ok(sampleAchievementsRaw.length >= 4);
  for (const item of sampleAchievementsRaw) {
    assert.equal(achievementItemSchema.safeParse(item).success, true);
  }
  assert.ok(sampleTestimonialsRaw.length >= 3);
  for (const item of sampleTestimonialsRaw) {
    assert.equal(testimonialItemSchema.safeParse(item).success, true);
  }
});

test('formatExperienceDuration computes concise months/years via calcTenure', () => {
  const now = new Date('2026-11-24T00:00:00.000Z');
  assert.equal(formatExperienceDuration('2026-06-01T00:00:00.000Z', null, now), '6 mos');
  assert.equal(
    formatExperienceDuration('2024-07-01T00:00:00.000Z', '2026-05-31T23:59:59.000Z', now),
    '1 yr 11 mos',
  );
  assert.equal(
    formatExperienceDuration('2022-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', now),
    '2 yrs',
  );
});

test('formatDateRange formats Present for null end date', () => {
  assert.equal(formatDateRange('2026-06-01T00:00:00.000Z', null), 'Jun 2026 – Present');
  assert.equal(
    formatDateRange('2024-07-01T00:00:00.000Z', '2026-05-31T00:00:00.000Z'),
    'Jul 2024 – May 2026',
  );
});

test('filterAndSortCertifications filters by issuer and sorts newest/oldest', () => {
  const parsed = sampleCertificationsRaw.map((item) => certificationItemSchema.parse(item));
  const newest = filterAndSortCertifications(parsed, 'all', 'newest');
  const oldest = filterAndSortCertifications(parsed, 'all', 'oldest');
  assert.ok(Date.parse(newest[0].issueDate) >= Date.parse(newest[newest.length - 1].issueDate));
  assert.ok(Date.parse(oldest[0].issueDate) <= Date.parse(oldest[oldest.length - 1].issueDate));

  const cuOnly = filterAndSortCertifications(parsed, 'Chandigarh University', 'newest');
  assert.equal(cuOnly.length, 1);
  assert.equal(cuOnly[0].issuer, 'Chandigarh University');

  const issuers = getUniqueIssuers(parsed);
  assert.equal(issuers.length, 5);
});

test('parseMetricForCountUp handles integer metrics with prefix/suffix and non-numeric values', () => {
  assert.deepEqual(parseMetricForCountUp('45%'), {
    numeric: 45,
    prefix: '',
    suffix: '%',
    raw: '45%',
  });
  assert.deepEqual(parseMetricForCountUp('20+'), {
    numeric: 20,
    prefix: '',
    suffix: '+',
    raw: '20+',
  });
  assert.deepEqual(parseMetricForCountUp('<200ms'), {
    numeric: 200,
    prefix: '<',
    suffix: 'ms',
    raw: '<200ms',
  });
  assert.equal(parseMetricForCountUp('TODO-VERIFY').numeric, null);
});

test('sortTestimonials places featured items before non-featured', () => {
  const parsed = sampleTestimonialsRaw.map((item) => testimonialItemSchema.parse(item));
  const sorted = sortTestimonials(parsed);
  assert.equal(sorted[0].featured, true);
  assert.equal(sorted[sorted.length - 1].featured, false);
});

test('getInitials generates clean 2-letter monograms', () => {
  assert.equal(getInitials('Bajaj Finserv'), 'BF');
  assert.equal(getInitials('MongoDB'), 'MO');
});

test('experienceItemSchema allows blank, null, Present, or omitted end date for current roles', () => {
  const base = { ...sampleExperienceRaw[0] };
  delete (base as Record<string, unknown>).id;
  const schema = experienceItemSchema.omit({ id: true });

  for (const endVal of ['', '   ', null, 'Present', 'current', undefined]) {
    const candidate = { ...base } as Record<string, unknown>;
    if (endVal === undefined) {
      delete candidate.end;
    } else {
      candidate.end = endVal;
    }
    const parsed = schema.safeParse(candidate);
    assert.equal(parsed.success, true, `Expected end=${String(endVal)} to succeed`);
    if (parsed.success) {
      assert.equal(parsed.data.end, null);
    }
  }

  assert.equal(schema.safeParse({ ...base, end: 'not-a-date' }).success, false);
});

process.stdout.write(`credentials tests passed: ${passed}/8\n`);
