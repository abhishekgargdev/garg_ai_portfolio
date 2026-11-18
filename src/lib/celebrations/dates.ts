import {
  CELEBRATION_DEFAULT_TIMEZONE,
  CELEBRATION_EVE_VERIFY_DAYS,
  CELEBRATION_ROLLING_YEARS_AHEAD,
  CELEBRATION_VERIFY_WINDOWS_DAYS,
} from '@/constants/celebrations';
import { addDaysToDateKey, diffDateKeys, getTodayInTimezone } from '@/lib/linkedin/timezone';
import type {
  CelebrationDayRecord,
  CelebrationFixedConfig,
  CelebrationObservanceConfig,
  CelebrationObservanceDate,
  CelebrationOccurrenceRecord,
  CelebrationRuleConfig,
} from '@/types/celebrations';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Pure Gregorian leap-year check.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns the number of days in a Gregorian month (1..12).
 */
export function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) {
    throw new RangeError(`Invalid month: ${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Pure resolver for fixed-date celebrations (clamps Feb 29 to Feb 28 in non-leap years if ever configured).
 */
export function resolveFixed(year: number, month: number, day: number): string {
  const maxDay = daysInMonth(year, month);
  const clampedDay = Math.min(Math.max(1, day), maxDay);
  return formatYmd(year, month, clampedDay);
}

/**
 * Pure resolver for Nth weekday of a month (e.g., 2nd Tuesday of October -> weekday=2, n=2).
 * Weekday follows JS convention: 0=Sunday .. 6=Saturday.
 * Supports n = 1..5 or n = -1 (last weekday of month).
 */
export function resolveNthWeekday(
  year: number,
  month: number,
  weekday: number,
  n: number,
): string {
  if (month < 1 || month > 12) {
    throw new RangeError(`Invalid month: ${month}`);
  }
  if (weekday < 0 || weekday > 6) {
    throw new RangeError(`Invalid weekday: ${weekday}`);
  }
  const totalDays = daysInMonth(year, month);

  if (n === -1) {
    const lastDayDow = new Date(Date.UTC(year, month - 1, totalDays)).getUTCDay();
    const diff = (lastDayDow - weekday + 7) % 7;
    return formatYmd(year, month, totalDays - diff);
  }

  if (n < 1 || n > 5) {
    throw new RangeError(`Invalid nth occurrence: ${n}`);
  }

  const firstDayDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const firstOffset = (weekday - firstDayDow + 7) % 7;
  const day = 1 + firstOffset + (n - 1) * 7;

  if (day > totalDays) {
    throw new RangeError(
      `Month ${year}-${pad2(month)} does not have occurrence #${n} of weekday ${weekday}`,
    );
  }
  return formatYmd(year, month, day);
}

/**
 * Pure resolver for 1-indexed day-of-year (e.g., 256 -> Sep 13 in common years, Sep 12 in leap years).
 */
export function resolveDayOfYear(year: number, dayOfYear: number): string {
  const maxDays = isLeapYear(year) ? 366 : 365;
  if (dayOfYear < 1 || dayOfYear > maxDays) {
    throw new RangeError(`dayOfYear ${dayOfYear} out of range 1..${maxDays} for ${year}`);
  }
  const dt = new Date(Date.UTC(year, 0, dayOfYear));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Pure resolver for date offset (e.g., Holika Dahan = Holi - 1 day).
 */
export function resolveOffset(baseDateKey: string, offsetDays: number): string {
  return addDaysToDateKey(baseDateKey, offsetDays);
}

/**
 * Computes all sub-observance dates relative to a main celebration date.
 */
export function resolveObservanceDates(
  mainDateKey: string,
  observances: CelebrationObservanceConfig[],
): CelebrationObservanceDate[] {
  return observances.map((obs) => ({
    label: obs.label,
    date: resolveOffset(mainDateKey, obs.offsetDays),
  }));
}

export interface DeterministicCelebrationInput {
  key: string;
  kind: 'fixed' | 'computed' | 'variable';
  fixed?: CelebrationFixedConfig | null;
  rule?: CelebrationRuleConfig | null;
  observances: CelebrationObservanceConfig[];
}

/**
 * Resolves a single fixed or computed celebration date for `year`.
 * Returns null for `variable` celebrations (those require grounded verification or admin override).
 */
export function resolveDeterministicDateForYear(
  day: DeterministicCelebrationInput,
  year: number,
  resolvedBaseDatesByKey: ReadonlyMap<string, string> = new Map(),
): { date: string; observanceDates: CelebrationObservanceDate[] } | null {
  let resolved: string | null = null;

  if (day.kind === 'fixed' && day.fixed) {
    resolved = resolveFixed(year, day.fixed.month, day.fixed.day);
  } else if (day.kind === 'computed' && day.rule) {
    if (
      day.rule.type === 'nth-weekday' &&
      day.rule.month !== undefined &&
      day.rule.weekday !== undefined &&
      day.rule.n !== undefined
    ) {
      resolved = resolveNthWeekday(year, day.rule.month, day.rule.weekday, day.rule.n);
    } else if (day.rule.type === 'day-of-year' && day.rule.dayOfYear !== undefined) {
      resolved = resolveDayOfYear(year, day.rule.dayOfYear);
    } else if (
      day.rule.type === 'offset-from' &&
      day.rule.baseKey &&
      day.rule.offsetDays !== undefined
    ) {
      const baseDate = resolvedBaseDatesByKey.get(day.rule.baseKey);
      if (baseDate) {
        resolved = resolveOffset(baseDate, day.rule.offsetDays);
      }
    }
  }

  if (!resolved) return null;
  return {
    date: resolved,
    observanceDates: resolveObservanceDates(resolved, day.observances),
  };
}

export interface ComputedOccurrenceSeed {
  celebrationKey: string;
  year: number;
  date: string;
  observanceDates: CelebrationObservanceDate[];
  status: 'computed';
  confidence: number;
  verifiedBy: 'rules';
}

/**
 * Generates rolling deterministic occurrences for fixed & computed celebrations across
 * `[startYear, startYear + yearsAhead]` in `Asia/Kolkata`.
 * Handles `offset-from` dependencies in a second pass.
 */
export function generateRollingOccurrences(
  days: DeterministicCelebrationInput[],
  referenceDate: Date = new Date(),
  yearsAhead = CELEBRATION_ROLLING_YEARS_AHEAD,
  timezone = CELEBRATION_DEFAULT_TIMEZONE,
): ComputedOccurrenceSeed[] {
  const todayKey = getTodayInTimezone(referenceDate, timezone);
  const startYear = Number(todayKey.slice(0, 4));
  const results: ComputedOccurrenceSeed[] = [];

  for (let offset = 0; offset <= yearsAhead; offset += 1) {
    const year = startYear + offset;
    const baseMap = new Map<string, string>();

    // Pass 1: fixed + non-offset computed rules
    const deferredOffsets: DeterministicCelebrationInput[] = [];
    for (const day of days) {
      if (day.kind === 'variable') continue;
      if (day.kind === 'computed' && day.rule?.type === 'offset-from') {
        deferredOffsets.push(day);
        continue;
      }
      const computed = resolveDeterministicDateForYear(day, year);
      if (!computed) continue;
      baseMap.set(day.key, computed.date);
      results.push({
        celebrationKey: day.key,
        year,
        date: computed.date,
        observanceDates: computed.observanceDates,
        status: 'computed',
        confidence: 1,
        verifiedBy: 'rules',
      });
    }

    // Pass 2: offset-from computed rules
    for (const day of deferredOffsets) {
      const computed = resolveDeterministicDateForYear(day, year, baseMap);
      if (!computed) continue;
      baseMap.set(day.key, computed.date);
      results.push({
        celebrationKey: day.key,
        year,
        date: computed.date,
        observanceDates: computed.observanceDates,
        status: 'computed',
        confidence: 1,
        verifiedBy: 'rules',
      });
    }
  }

  return results;
}

export interface VerificationDueCheck {
  due: boolean;
  reason: string;
  daysUntil: number | null;
}

/**
 * Pure schedule evaluator for variable celebration verification:
 * Triggers at 120d, 30d, and 7d before the occurrence date (plus 1d before for `eve`/`both`),
 * or immediately when an upcoming occurrence is `unverified` or has no date yet.
 * Also re-checks locked admin overrides within the 30d/7d window ONLY to report discrepancies
 * (caller never overwrites locked dates).
 */
export function shouldVerifyOccurrence(
  day: Pick<CelebrationDayRecord, 'kind' | 'active' | 'postPolicy'>,
  occurrence: Pick<
    CelebrationOccurrenceRecord,
    'date' | 'status' | 'verifiedAt' | 'lockedByAdmin'
  > | null,
  todayDateKey: string,
): VerificationDueCheck {
  if (day.kind !== 'variable') {
    return { due: false, reason: 'Deterministic date does not require web verification', daysUntil: null };
  }
  if (!day.active) {
    return { due: false, reason: 'Celebration is inactive', daysUntil: null };
  }

  if (!occurrence || !occurrence.date) {
    return { due: true, reason: 'Missing occurrence date for variable celebration', daysUntil: null };
  }

  const daysUntil = diffDateKeys(occurrence.date, todayDateKey);
  if (daysUntil < 0) {
    return { due: false, reason: 'Occurrence already passed', daysUntil };
  }

  const lastVerifiedDateKey = occurrence.verifiedAt
    ? occurrence.verifiedAt.slice(0, 10)
    : null;
  const daysSinceVerified = lastVerifiedDateKey
    ? diffDateKeys(todayDateKey, lastVerifiedDateKey)
    : Number.POSITIVE_INFINITY;

  // Never hammer verification twice in the same day via cron
  if (daysSinceVerified === 0 && occurrence.status === 'verified') {
    return { due: false, reason: 'Already verified today', daysUntil };
  }

  if (occurrence.status === 'unverified' && daysUntil <= 180) {
    return { due: true, reason: 'Upcoming variable occurrence is unverified', daysUntil };
  }

  const windows: number[] = [...CELEBRATION_VERIFY_WINDOWS_DAYS];
  if (day.postPolicy.postOn === 'eve' || day.postPolicy.postOn === 'both') {
    windows.push(CELEBRATION_EVE_VERIFY_DAYS);
  }

  // Find the tightest applicable checkpoint window that the occurrence has entered
  for (const checkpoint of [...windows].sort((a, b) => a - b)) {
    if (daysUntil <= checkpoint) {
      // Check if we already verified inside this checkpoint window
      if (!lastVerifiedDateKey) {
        return { due: true, reason: `Entered ${checkpoint}d verification window`, daysUntil };
      }
      const daysUntilAtLastVerify = diffDateKeys(occurrence.date, lastVerifiedDateKey);
      if (daysUntilAtLastVerify > checkpoint) {
        return {
          due: true,
          reason: `Crossed ${checkpoint}d re-verification checkpoint`,
          daysUntil,
        };
      }
      return {
        due: false,
        reason: `Already verified within ${checkpoint}d window`,
        daysUntil,
      };
    }
  }

  return { due: false, reason: `Outside 120d verification window (${daysUntil}d away)`, daysUntil };
}

/**
 * Pure guard used by LinkedIn post generator and scheduler:
 * Variable celebrations MUST be `verified` or `manual_override` before generating or publishing.
 */
export function isCelebrationOccurrencePostable(
  day: Pick<CelebrationDayRecord, 'kind'>,
  occurrence: Pick<CelebrationOccurrenceRecord, 'status'> | null,
): { allowed: boolean; reason?: string } {
  if (!occurrence) {
    return { allowed: false, reason: 'date not verified' };
  }
  if (day.kind === 'variable') {
    if (occurrence.status === 'verified' || occurrence.status === 'manual_override') {
      return { allowed: true };
    }
    return { allowed: false, reason: 'date not verified' };
  }
  // Fixed or computed dates are deterministically verified by rules or admin override
  if (
    occurrence.status === 'computed' ||
    occurrence.status === 'verified' ||
    occurrence.status === 'manual_override'
  ) {
    return { allowed: true };
  }
  return { allowed: false, reason: 'date not verified' };
}
