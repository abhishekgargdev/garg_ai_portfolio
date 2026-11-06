import {
  CELEBRATION_DEFAULT_TIMEZONE,
  MIGRATED_BUILTIN_CELEBRATIONS,
} from '@/constants/celebrations';
import { resolveDeterministicDateForYear } from '@/lib/celebrations/dates';
import { diffDateKeys, getTodayInTimezone } from '@/lib/linkedin/timezone';
import type { UpcomingCelebrationRecord } from '@/types/linkedin';

/**
 * Synchronous deterministic celebration resolver using the new Celebration Date Engine.
 * Fixes legacy static-date bugs (Programmers' Day 256th day, Ada Lovelace 2nd Tue Oct,
 * verified seed dates for Holi/Diwali) while async DB/verified occurrences are loaded via
 * `celebrationVerifyService.getUpcomingPostableCelebrations`.
 */
export function getBuiltinUpcomingCelebrations(
  windowDays = 14,
  referenceDate: Date = new Date(),
): UpcomingCelebrationRecord[] {
  const todayKey = getTodayInTimezone(referenceDate, CELEBRATION_DEFAULT_TIMEZONE);
  const currentYear = Number(todayKey.slice(0, 4));
  const yearsToCheck = [currentYear, currentYear + 1];
  const results: UpcomingCelebrationRecord[] = [];
  const seen = new Set<string>();

  for (const year of yearsToCheck) {
    for (const entry of MIGRATED_BUILTIN_CELEBRATIONS) {
      if (!entry.active) continue;
      let resolvedDate: string | null = null;

      if (entry.kind === 'variable') {
        const seed = entry.seedDatesByYear?.[year];
        // Guard rule: only include verified variable dates
        if (seed && seed.status === 'verified') {
          resolvedDate = seed.date;
        }
      } else {
        const computed = resolveDeterministicDateForYear(entry, year);
        resolvedDate = computed?.date ?? null;
      }

      if (!resolvedDate) continue;
      const daysAway = diffDateKeys(resolvedDate, todayKey);
      if (daysAway >= 0 && daysAway <= windowDays) {
        const dedupeKey = `${entry.key}:${resolvedDate}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        results.push({
          id: entry.key,
          title: entry.title,
          date: resolvedDate,
          daysAway,
          category:
            entry.category === 'religious-global' || entry.category === 'custom'
              ? 'global'
              : entry.category,
          summary: entry.summary,
          source: 'builtin',
        });
      }
    }
  }

  return results.sort((a, b) => a.daysAway - b.daysAway);
}

/**
 * Async loader backed by the Celebration Date Engine (database occurrences + verification guard).
 * Unverified variable celebrations are excluded automatically.
 */
export async function fetchUpcomingCelebrations(
  windowDays = 14,
  referenceDate: Date = new Date(),
): Promise<UpcomingCelebrationRecord[]> {
  try {
    const { celebrationVerifyService } = await import('@/services/celebrationVerify.service');
    return await celebrationVerifyService.getUpcomingPostableCelebrations(
      windowDays,
      referenceDate,
    );
  } catch {
    return getBuiltinUpcomingCelebrations(windowDays, referenceDate);
  }
}
