import { calcTenure, formatMonthYear } from '@/lib/career-clock';
import type { CertificationSortOption } from '@/constants/credentials';
import type {
  CertificationItemData,
  ExperienceItemData,
  TestimonialItemData,
} from '@/types/credentials';

/**
 * Computes a concise human-readable duration string (e.g. "5 mos", "1 yr 4 mos", "2 yrs")
 * using the shared `calcTenure` utility so Career Clock and Experience stay mathematically consistent.
 */
export function formatExperienceDuration(
  start: string | Date,
  end: string | Date | null,
  now: Date = new Date(),
): string {
  const breakdown = calcTenure([{ start, end }], now);
  if (breakdown.totalMs <= 0) {
    return '< 1 mo';
  }

  // Round up partial final month when >= 15 days so a Jun 1 -> Oct 31 role reads cleanly as "5 mos"
  let years = breakdown.years;
  let months = breakdown.months + (breakdown.days >= 15 ? 1 : 0);
  if (months >= 12) {
    years += Math.floor(months / 12);
    months %= 12;
  }

  const parts: string[] = [];
  if (years > 0) {
    parts.push(`${years} ${years === 1 ? 'yr' : 'yrs'}`);
  }
  if (months > 0) {
    parts.push(`${months} ${months === 1 ? 'mo' : 'mos'}`);
  }

  return parts.length > 0 ? parts.join(' ') : '< 1 mo';
}

/**
 * Formats a start/end pair as "Jun 2026 – Present" or "Jul 2023 – May 2026".
 */
export function formatDateRange(
  start: string | Date,
  end: string | Date | null,
): string {
  const startLabel = formatMonthYear(start);
  const endLabel = end ? formatMonthYear(end) : 'Present';
  if (!startLabel) return endLabel;
  return `${startLabel} – ${endLabel}`;
}

/**
 * Sorts Experience items deterministically by `order` ascending.
 */
export function sortExperienceItems(
  items: readonly ExperienceItemData[],
): ExperienceItemData[] {
  return [...items].sort((a, b) => a.order - b.order);
}

/**
 * Filters Certifications by issuer ('all' keeps all) and sorts by `issueDate` newest/oldest.
 */
export function filterAndSortCertifications(
  items: readonly CertificationItemData[],
  issuer = 'all',
  sortBy: CertificationSortOption = 'newest',
): CertificationItemData[] {
  const filtered =
    issuer === 'all'
      ? [...items]
      : items.filter((cert) => cert.issuer.toLowerCase() === issuer.toLowerCase());

  return filtered.sort((a, b) => {
    const aMs = Date.parse(a.issueDate) || 0;
    const bMs = Date.parse(b.issueDate) || 0;
    if (aMs !== bMs) {
      return sortBy === 'newest' ? bMs - aMs : aMs - bMs;
    }
    return a.order - b.order;
  });
}

/**
 * Extracts unique certification issuers with counts, sorted alphabetically.
 */
export function getUniqueIssuers(
  items: readonly CertificationItemData[],
): Array<{ issuer: string; count: number }> {
  const map = new Map<string, number>();
  for (const cert of items) {
    const key = cert.issuer.trim();
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([issuer, count]) => ({ issuer, count }));
}

export interface ParsedCountUpMetric {
  numeric: number | null;
  prefix: string;
  suffix: string;
  raw: string;
}

/**
 * Parses concise metric values like "99.9%", "40+", "<200ms", or "5x" so `CountUp`
 * can animate pure integer metrics while non-integer or TODO-VERIFY strings render cleanly.
 */
export function parseMetricForCountUp(rawValue: string): ParsedCountUpMetric {
  const trimmed = rawValue.trim();
  const match = /^([^0-9-]*?)(\d+)([^0-9]*)$/.exec(trimmed);
  if (!match) {
    return { numeric: null, prefix: '', suffix: '', raw: trimmed };
  }
  const parsed = Number.parseInt(match[2], 10);
  if (!Number.isFinite(parsed)) {
    return { numeric: null, prefix: '', suffix: '', raw: trimmed };
  }
  return {
    numeric: parsed,
    prefix: match[1] ?? '',
    suffix: match[3] ?? '',
    raw: trimmed,
  };
}

/**
 * Sorts Testimonials with featured quotes first, then by `order` ascending.
 */
export function sortTestimonials(
  items: readonly TestimonialItemData[],
): TestimonialItemData[] {
  return [...items].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return a.order - b.order;
  });
}

/**
 * Returns crisp 1–2 letter uppercase initials for monogram avatars/issuer emblems.
 */
export function getInitials(name: string): string {
  const tokens = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return 'AG';
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return `${tokens[0][0] ?? ''}${tokens[tokens.length - 1][0] ?? ''}`.toUpperCase();
}
