import { LINKEDIN_SCHEDULER_DEFAULTS, WEEKDAY_NAMES } from '@/constants/linkedin';

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates an IANA timezone string using Intl.DateTimeFormat, falling back safely to Asia/Kolkata.
 */
export function resolveValidTimezone(tz?: string | null): string {
  const candidate = (tz || '').trim() || LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE;
  }
}

/**
 * Formats an instant `Date` as a `YYYY-MM-DD` calendar date string in the specified IANA timezone.
 * Correctly handles midnight boundaries such as IST (UTC+05:30: 18:29 UTC = day N, 18:31 UTC = day N+1).
 */
export function formatDateInTimezone(date: Date, timeZone: string): string {
  const safeTz = resolveValidTimezone(timeZone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getTodayInTimezone(now: Date, timeZone: string): string {
  return formatDateInTimezone(now, timeZone);
}

/**
 * Parses a `YYYY-MM-DD` date key into a UTC noon Date object to avoid DST/offset rollover issues
 * when performing pure calendar arithmetic (adding days, weekday calculation, ISO week keys).
 */
export function parseDateKeyToUtcNoon(dateKey: string): Date {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKeyToUtcNoon(dateKey);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns whole calendar days difference: `laterKey - earlierKey`.
 * Positive when `laterKey` is after `earlierKey`.
 */
export function diffDateKeys(laterKey: string, earlierKey: string): number {
  const laterMs = parseDateKeyToUtcNoon(laterKey).getTime();
  const earlierMs = parseDateKeyToUtcNoon(earlierKey).getTime();
  return Math.round((laterMs - earlierMs) / 86_400_000);
}

/**
 * Returns weekday index (0 = Sunday .. 6 = Saturday) for a `YYYY-MM-DD` date key.
 */
export function getWeekdayForDateKey(dateKey: string): number {
  return parseDateKeyToUtcNoon(dateKey).getUTCDay();
}

export function getWeekdayNameForDateKey(dateKey: string): string {
  return WEEKDAY_NAMES[getWeekdayForDateKey(dateKey)] ?? 'Day';
}

export function getDayOfMonthForDateKey(dateKey: string): number {
  return parseDateKeyToUtcNoon(dateKey).getUTCDate();
}

export function getMonthAndDayForDateKey(dateKey: string): { month: number; day: number } {
  const d = parseDateKeyToUtcNoon(dateKey);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/**
 * Returns the ISO week identifier (`YYYY-Www`) for a `YYYY-MM-DD` date key so weekly caps
 * (`maxPerWeek`, `maxPostsPerWeek`) group dates consistently across month/year boundaries.
 */
export function getIsoWeekKeyFromDateKey(dateKey: string): string {
  const d = parseDateKeyToUtcNoon(dateKey);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Computes an approximate ISO timestamp for `scheduledFor` (used by legacy calendar UI sorting)
 * corresponding to `scheduledDate` in `timeZone` at a nominal morning hour (default 09:00 local).
 */
export function buildScheduledForIso(
  dateKey: string,
  preferredTime?: string | null,
  timeZone?: string,
): string {
  const safeTz = resolveValidTimezone(timeZone);
  let hours = 9;
  let minutes = 0;

  if (preferredTime) {
    const m24 = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(preferredTime.trim());
    if (m24) {
      let h = Number(m24[1]);
      const min = Number(m24[2]);
      const meridiem = m24[3]?.toLowerCase();
      if (meridiem === 'pm' && h < 12) h += 12;
      if (meridiem === 'am' && h === 12) h = 0;
      if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
        hours = h;
        minutes = min;
      }
    }
  }

  // Compute UTC offset of target timezone on that date via Intl
  const approxUtc = parseDateKeyToUtcNoon(dateKey);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(approxUtc);

  const tzY = Number(parts.find((p) => p.type === 'year')?.value ?? '1970');
  const tzM = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const tzD = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  const tzH = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  const tzMin = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');

  const tzAsUtcMs = Date.UTC(tzY, tzM - 1, tzD, tzH, tzMin, 0);
  const offsetMs = tzAsUtcMs - approxUtc.getTime();

  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) return approxUtc.toISOString();
  const targetLocalAsUtc = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    hours,
    minutes,
    0,
  );
  return new Date(targetLocalAsUtc - offsetMs).toISOString();
}
