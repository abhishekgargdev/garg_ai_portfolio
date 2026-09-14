export interface TenurePeriodInput {
  start: string | Date;
  end: string | Date | null;
  relevant?: boolean;
}

export interface MergedInterval {
  startMs: number;
  endMs: number;
}

export interface TenureBreakdown {
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Progress toward the next full year, in [0, 1]. */
  yearProgress: number;
  /** Total elapsed milliseconds across merged non-overlapping periods. */
  totalMs: number;
  /** Number of valid input periods included in this calculation. */
  periodCount: number;
  /** Earliest start date among valid periods, or null if none. */
  earliestStart: Date | null;
}

function toValidDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Returns the exact number of calendar days in a UTC month (1-indexed month: 1..12),
 * properly accounting for leap years (Feb = 29 in leap years, 28 otherwise).
 */
export function daysInUtcMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(Date.UTC(year, monthIndexZeroBased + 1, 0)).getUTCDate();
}

/**
 * Adds a number of whole years to a UTC Date while clamping Feb 29 -> Feb 28 on non-leap years.
 */
function addUtcYears(base: Date, yearsToAdd: number): Date {
  const targetYear = base.getUTCFullYear() + yearsToAdd;
  const month = base.getUTCMonth();
  const maxDay = daysInUtcMonth(targetYear, month);
  const day = Math.min(base.getUTCDate(), maxDay);
  return new Date(
    Date.UTC(
      targetYear,
      month,
      day,
      base.getUTCHours(),
      base.getUTCMinutes(),
      base.getUTCSeconds(),
      base.getUTCMilliseconds(),
    ),
  );
}

/**
 * Merges overlapping or contiguous date intervals so overlapping periods are counted once
 * and gaps between periods are excluded.
 */
export function mergeTenurePeriods(
  periods: TenurePeriodInput[],
  now: Date = new Date(),
): { merged: MergedInterval[]; validCount: number; earliestStart: Date | null } {
  const nowMs = now.getTime();
  const rawIntervals: MergedInterval[] = [];

  for (const period of periods) {
    const startDate = toValidDate(period.start);
    if (!startDate) continue;

    const endDate = period.end === null ? now : toValidDate(period.end);
    if (!endDate) continue;

    const startMs = startDate.getTime();
    const endMs = period.end === null ? nowMs : Math.min(endDate.getTime(), nowMs);

    if (endMs <= startMs) continue;
    rawIntervals.push({ startMs, endMs });
  }

  if (rawIntervals.length === 0) {
    return { merged: [], validCount: 0, earliestStart: null };
  }

  rawIntervals.sort((a, b) => a.startMs - b.startMs);

  const merged: MergedInterval[] = [{ ...rawIntervals[0] }];
  for (let i = 1; i < rawIntervals.length; i += 1) {
    const next = rawIntervals[i];
    const current = merged[merged.length - 1];
    if (next.startMs <= current.endMs) {
      current.endMs = Math.max(current.endMs, next.endMs);
    } else {
      merged.push({ ...next });
    }
  }

  return {
    merged,
    validCount: rawIntervals.length,
    earliestStart: new Date(rawIntervals[0].startMs),
  };
}

/**
 * Pure calendar-accurate tenure calculator.
 * - Merges overlapping periods (counted once) and excludes employment gaps.
 * - Resolves ongoing periods (`end: null`) against `now`.
 * - Performs exact UTC calendar decomposition with leap-year and multi-month borrow logic.
 * - Computes `yearProgress` in `[0, 1]` toward the next full year anniversary.
 */
export function calcTenure(
  periods: TenurePeriodInput[],
  now: Date = new Date(),
): TenureBreakdown {
  const { merged, validCount, earliestStart } = mergeTenurePeriods(periods, now);

  if (merged.length === 0) {
    return {
      years: 0,
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      yearProgress: 0,
      totalMs: 0,
      periodCount: 0,
      earliestStart: null,
    };
  }

  const totalMs = merged.reduce((sum, interval) => sum + (interval.endMs - interval.startMs), 0);
  const anchorEndMs = merged[merged.length - 1].endMs;
  const anchorEnd = new Date(anchorEndMs);
  const effectiveStart = new Date(anchorEndMs - totalMs);

  let years = anchorEnd.getUTCFullYear() - effectiveStart.getUTCFullYear();
  let months = anchorEnd.getUTCMonth() - effectiveStart.getUTCMonth();
  let days = anchorEnd.getUTCDate() - effectiveStart.getUTCDate();
  let hours = anchorEnd.getUTCHours() - effectiveStart.getUTCHours();
  let minutes = anchorEnd.getUTCMinutes() - effectiveStart.getUTCMinutes();
  let seconds = anchorEnd.getUTCSeconds() - effectiveStart.getUTCSeconds();

  if (seconds < 0) {
    seconds += 60;
    minutes -= 1;
  }
  if (minutes < 0) {
    minutes += 60;
    hours -= 1;
  }
  if (hours < 0) {
    hours += 24;
    days -= 1;
  }

  // Track which calendar month we are borrowing from so leap years (Feb 29 vs 28)
  // and end-of-month edge cases (e.g. Jan 31 -> Mar 1) remain exact.
  let borrowYear = anchorEnd.getUTCFullYear();
  let borrowMonth = anchorEnd.getUTCMonth();
  while (days < 0) {
    borrowMonth -= 1;
    if (borrowMonth < 0) {
      borrowMonth = 11;
      borrowYear -= 1;
    }
    days += daysInUtcMonth(borrowYear, borrowMonth);
    months -= 1;
  }

  while (months < 0) {
    months += 12;
    years -= 1;
  }

  years = Math.max(0, years);

  const currentAnniversary = addUtcYears(effectiveStart, years);
  const nextAnniversary = addUtcYears(effectiveStart, years + 1);
  const yearSpanMs = nextAnniversary.getTime() - currentAnniversary.getTime();
  const rawProgress =
    yearSpanMs > 0 ? (anchorEndMs - currentAnniversary.getTime()) / yearSpanMs : 0;
  const yearProgress = Math.min(1, Math.max(0, rawProgress));

  return {
    years,
    months,
    days,
    hours,
    minutes,
    seconds,
    yearProgress,
    totalMs,
    periodCount: validCount,
    earliestStart,
  };
}

/**
 * Formats an earliest start date into a compact label like "Jan 2022".
 */
export function formatMonthYear(dateInput: Date | string | null | undefined): string {
  const date = toValidDate(dateInput ?? null);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
