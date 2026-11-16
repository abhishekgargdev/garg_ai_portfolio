import type { CalendarEventType, CalendarVisibility } from '@/constants/calendar';
import { addDaysToDateKey, formatDateInTimezone } from '@/lib/linkedin/timezone';
import type { CalendarEventDto } from '@/types/calendar';

export interface CalendarAdapterContext {
  from: string;
  to: string;
  timezone: string;
  visibility: CalendarVisibility;
  /** Expanded UTC window matching [from - 1 day, to + 1 day] for MongoDB date indexes */
  fromUtc: Date;
  toUtc: Date;
}

/**
 * Contract implemented by every event source adapter.
 * Adding a new event source requires creating one adapter file implementing this interface
 * and registering it in src/lib/calendar/adapters/index.ts.
 */
export interface CalendarSourceAdapter {
  readonly id: string;
  readonly eventType: CalendarEventType;
  readonly sourceModel: string;
  /** When true, adapter is skipped entirely during visibility === 'public' queries */
  readonly internalOnly: boolean;
  fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]>;
}

/**
 * Converts a Date or date-like string into a YYYY-MM-DD key in the target IANA timezone.
 * Preserves bare YYYY-MM-DD strings directly to prevent timezone-shift off-by-one bugs.
 */
export function toDateKeyInTz(
  value: Date | string | null | undefined,
  timezone: string,
): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    if (/^\d{4}-\d{2}$/.test(trimmed)) {
      return `${trimmed}-01`;
    }
    if (/^\d{4}$/.test(trimmed)) {
      return `${trimmed}-01-01`;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return formatDateInTimezone(parsed, timezone);
  }
  if (Number.isNaN(value.getTime())) return null;
  return formatDateInTimezone(value, timezone);
}

/**
 * Builds a generous UTC Date range covering [from - 1 day, to + 1 day] so timezone offsets
 * (UTC-12 to UTC+14) never miss boundary events on indexed MongoDB Date queries.
 */
export function buildUtcRangeForDateKeys(from: string, to: string): { fromUtc: Date; toUtc: Date } {
  const paddedFrom = addDaysToDateKey(from, -1);
  const paddedTo = addDaysToDateKey(to, 2);
  return {
    fromUtc: new Date(`${paddedFrom}T00:00:00.000Z`),
    toUtc: new Date(`${paddedTo}T00:00:00.000Z`),
  };
}

/**
 * Returns true if the event date range [date, endDate || date] overlaps [from, to].
 */
export function overlapsDateRange(
  date: string,
  endDate: string | null,
  from: string,
  to: string,
): boolean {
  const effectiveEnd = endDate && endDate >= date ? endDate : date;
  return date <= to && effectiveEnd >= from;
}
