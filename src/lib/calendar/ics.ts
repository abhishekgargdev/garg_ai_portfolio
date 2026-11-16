import { CALENDAR_DEFAULTS, CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { addDaysToDateKey } from '@/lib/linkedin/timezone';
import type { CalendarEventDto } from '@/types/calendar';

/**
 * Escapes text values per RFC 5545 Section 3.3.11 (backslash, semicolon, comma, newline).
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds an iCalendar content line at 75 octets per RFC 5545 Section 3.1.
 */
export function foldIcsLine(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    const limit = chunks.length === 0 ? 75 : 74; // continuation lines have leading space
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

function formatIcsDateKey(dateKey: string): string {
  return dateKey.replace(/-/g, '');
}

function formatIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Generates an RFC 5545 compliant iCalendar (.ics) feed string for Google Calendar / Apple Calendar subscription.
 */
export function buildIcsFeed(
  events: CalendarEventDto[],
  options: {
    timezone: string;
    siteUrl: string;
    feedName?: string;
    now?: Date;
  },
): string {
  const stamp = formatIcsUtcStamp(options.now ?? new Date());
  const feedName = options.feedName || CALENDAR_DEFAULTS.ICS_FEED_NAME;
  const baseUrl = options.siteUrl.replace(/\/+$/, '');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${CALENDAR_DEFAULTS.ICS_PROD_ID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(feedName)}`,
    `X-WR-TIMEZONE:${escapeIcsText(options.timezone)}`,
  ];

  for (const evt of events) {
    const startKey = formatIcsDateKey(evt.date);
    // RFC 5545 VALUE=DATE DTEND is non-inclusive, so add 1 day to inclusive endDate (or startDate)
    const inclusiveEnd = evt.endDate && evt.endDate >= evt.date ? evt.endDate : evt.date;
    const endKey = formatIcsDateKey(addDaysToDateKey(inclusiveEnd, 1));
    const typeLabel = CALENDAR_EVENT_TYPE_META[evt.type]?.shortLabel ?? evt.type;
    const uidSafe = evt.id.replace(/[^a-zA-Z0-9._-]/g, '-');

    const descParts = [
      evt.subtitle,
      evt.description,
      `Type: ${typeLabel} | Status: ${evt.status}`,
    ].filter((s): s is string => Boolean(s && s.trim()));

    const fullUrl = evt.externalUrl || (evt.url.startsWith('http') ? evt.url : `${baseUrl}${evt.url}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uidSafe}@abhishekgarg.dev`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startKey}`);
    lines.push(`DTEND;VALUE=DATE:${endKey}`);
    lines.push(`SUMMARY:${escapeIcsText(`[${typeLabel}] ${evt.title}`)}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    }
    if (fullUrl) {
      lines.push(`URL:${fullUrl}`);
    }
    const categories = [typeLabel, ...evt.tags.slice(0, 5)].map(escapeIcsText).join(',');
    if (categories) {
      lines.push(`CATEGORIES:${categories}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/**
 * Neutralizes spreadsheet formula injection characters (=, +, -, @, tab, CR) and quotes RFC 4180 CSV cells.
 */
export function escapeCalendarCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Exports filtered calendar events to a safe RFC 4180 CSV document.
 */
export function buildCalendarCsv(events: CalendarEventDto[]): string {
  const headers = [
    'Date',
    'End Date',
    'Type',
    'Title',
    'Subtitle',
    'Status',
    'Visibility',
    'Tags',
    'Source',
    'URL',
  ];
  const rows = events.map((evt) =>
    [
      evt.date,
      evt.endDate ?? '',
      CALENDAR_EVENT_TYPE_META[evt.type]?.label ?? evt.type,
      evt.title,
      evt.subtitle,
      evt.status,
      evt.isPublic ? 'Public' : 'Private',
      evt.tags.join(', '),
      evt.sourceModel,
      evt.externalUrl || evt.url,
    ]
      .map(escapeCalendarCsvCell)
      .join(','),
  );
  return [headers.map(escapeCalendarCsvCell).join(','), ...rows].join('\r\n');
}
