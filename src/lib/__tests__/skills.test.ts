import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import sampleSkillsRaw from '@/data/samples/skills.json';
import { SUPPORTED_SKILL_ICON_KEYS } from '@/constants/skills';
import {
  FALLBACK_SKILL_ICON,
  resolveSkillCategoryIcon,
  resolveSkillIcon,
} from '@/lib/skill-icons';
import {
  filterSkillCategories,
  formatYearsUsed,
  getProficiencyLabel,
  getProficiencyPercent,
  getTotalSkillCount,
  searchSkillsAcrossCategories,
  sortSkillCategories,
} from '@/lib/skills';
import { skillCategorySchema } from '@/lib/validators/skills';
import type { SkillCategoryData } from '@/types/skills';

const parsedSamples: SkillCategoryData[] = (sampleSkillsRaw as unknown[]).map((raw) =>
  skillCategorySchema.parse(raw),
);

describe('skills domain utilities & sample data', () => {
  it('validates all 10 seeded skill categories against Zod schema', () => {
    assert.equal(parsedSamples.length, 10);
    assert.ok(getTotalSkillCount(parsedSamples) >= 50);
  });

  it('sorts categories deterministically by order then name', () => {
    const shuffled = [...parsedSamples].reverse();
    const sorted = sortSkillCategories(shuffled);
    assert.equal(sorted[0]?.name, 'Programming Languages');
    assert.equal(sorted[sorted.length - 1]?.name, 'Process & Tooling');
  });

  it('searches across all categories and preserves category labels', () => {
    const redisMatches = searchSkillsAcrossCategories(parsedSamples, 'redis');
    assert.ok(redisMatches.length >= 2);
    assert.ok(redisMatches.every((m) => m.categoryName === 'Databases & ORM'));

    const aiMatches = searchSkillsAcrossCategories(parsedSamples, 'claude');
    assert.equal(aiMatches.length, 1);
    assert.equal(aiMatches[0]?.categoryName, 'AI & LLM Engineering');
  });

  it('filters categories by featured flag and query string', () => {
    const featured = filterSkillCategories(parsedSamples, { featured: true });
    assert.equal(featured.length, 10);
    assert.ok(featured.every((c) => c.skills.every((s) => s.featured)));

    const filtered = filterSkillCategories(parsedSamples, { q: 'razorpay' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.id, 'payments-integrations');
  });

  it('computes clamped proficiency percentages and readable labels', () => {
    assert.equal(getProficiencyPercent(1), 20);
    assert.equal(getProficiencyPercent(5), 100);
    assert.equal(getProficiencyPercent(99), 100);
    assert.equal(getProficiencyLabel(5), 'Expert');
    assert.equal(getProficiencyLabel(1), 'Foundational');
  });

  it('formats yearsUsed cleanly for singular, integer, and fractional durations', () => {
    assert.equal(formatYearsUsed(0), '< 1 yr');
    assert.equal(formatYearsUsed(1), '1 yr');
    assert.equal(formatYearsUsed(3), '3 yrs');
    assert.equal(formatYearsUsed(2.5), '2.5 yrs');
  });

  it('resolves every supported iconKey and falls back to generic chip icon for unknown keys', () => {
    for (const key of SUPPORTED_SKILL_ICON_KEYS) {
      const icon = resolveSkillIcon(key);
      assert.notEqual(icon, FALLBACK_SKILL_ICON, `Expected dedicated icon for key "${key}"`);
    }
    assert.equal(resolveSkillIcon('completely-unknown-tool'), FALLBACK_SKILL_ICON);
    assert.equal(resolveSkillIcon(''), FALLBACK_SKILL_ICON);
    assert.notEqual(resolveSkillCategoryIcon('brain'), FALLBACK_SKILL_ICON);
    assert.equal(resolveSkillCategoryIcon('unknown-cat'), FALLBACK_SKILL_ICON);
  });
});
