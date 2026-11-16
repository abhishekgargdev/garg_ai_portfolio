import {
  Award,
  Briefcase,
  Calendar,
  Clock,
  Compass,
  FileText,
  Folder,
  GraduationCap,
  Inbox,
  Key,
  Linkedin,
  MessageSquare,
  Sparkles,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import {
  CALENDAR_DEFAULTS,
  type CalendarColorKey,
  type CalendarEventStatus,
  type CalendarIconKey,
  type CalendarViewMode,
} from '@/constants/calendar';
import { addDaysToDateKey } from '@/lib/linkedin/timezone';
import type { CalendarEventDto } from '@/types/calendar';

export const CALENDAR_ICON_MAP: Record<CalendarIconKey, LucideIcon> = {
  linkedin: Linkedin,
  folder: Folder,
  'file-text': FileText,
  trophy: Trophy,
  award: Award,
  briefcase: Briefcase,
  compass: Compass,
  calendar: Calendar,
  inbox: Inbox,
  'message-square': MessageSquare,
  'graduation-cap': GraduationCap,
  clock: Clock,
  key: Key,
  sparkles: Sparkles,
};

export interface CalendarColorClasses {
  chip: string;
  dot: string;
  text: string;
  subtleBg: string;
  border: string;
}

export const CALENDAR_COLOR_CLASSES: Record<CalendarColorKey, CalendarColorClasses> = {
  teal: {
    chip: 'border-teal-500/35 bg-teal-500/12 text-teal-700 dark:text-teal-300',
    dot: 'bg-teal-500',
    text: 'text-teal-600 dark:text-teal-400',
    subtleBg: 'bg-teal-500/10',
    border: 'border-teal-500/35',
  },
  sky: {
    chip: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
    dot: 'bg-sky-500',
    text: 'text-sky-600 dark:text-sky-400',
    subtleBg: 'bg-sky-500/10',
    border: 'border-sky-500/35',
  },
  indigo: {
    chip: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    dot: 'bg-indigo-500',
    text: 'text-indigo-600 dark:text-indigo-400',
    subtleBg: 'bg-indigo-500/10',
    border: 'border-indigo-500/35',
  },
  emerald: {
    chip: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
    subtleBg: 'bg-emerald-500/10',
    border: 'border-emerald-500/35',
  },
  amber: {
    chip: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    subtleBg: 'bg-amber-500/10',
    border: 'border-amber-500/35',
  },
  rose: {
    chip: 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
    text: 'text-rose-600 dark:text-rose-400',
    subtleBg: 'bg-rose-500/10',
    border: 'border-rose-500/35',
  },
  violet: {
    chip: 'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    dot: 'bg-violet-500',
    text: 'text-violet-600 dark:text-violet-400',
    subtleBg: 'bg-violet-500/10',
    border: 'border-violet-500/35',
  },
  slate: {
    chip: 'border-slate-500/35 bg-slate-500/12 text-slate-700 dark:text-slate-300',
    dot: 'bg-slate-400',
    text: 'text-slate-600 dark:text-slate-400',
    subtleBg: 'bg-slate-500/10',
    border: 'border-slate-500/35',
  },
};

export function getStatusLabel(status: CalendarEventStatus): string {
  switch (status) {
    case 'auto_draft':
      return 'Auto Draft';
    case 'published':
      return 'Published';
    case 'posted':
      return 'Posted';
    case 'publishing':
      return 'Publishing';
    case 'scheduled':
      return 'Scheduled';
    case 'approved':
      return 'Approved';
    case 'draft':
      return 'Draft';
    case 'idea':
      return 'Idea';
    case 'blocked':
      return 'Blocked';
    case 'failed':
      return 'Failed';
    case 'skipped':
      return 'Skipped';
    case 'rejected':
      return 'Rejected';
    case 'new':
      return 'New';
    case 'open':
      return 'Open';
    case 'resolved':
      return 'Resolved';
    case 'warning':
      return 'Warning';
    case 'expired':
      return 'Expired';
    case 'completed':
      return 'Completed';
    default:
      return 'Info';
  }
}

export function getStatusBadgeVariant(
  status: CalendarEventStatus,
): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'posted':
    case 'published':
    case 'resolved':
    case 'completed':
      return 'success';
    case 'scheduled':
    case 'approved':
      return 'accent';
    case 'auto_draft':
    case 'warning':
    case 'new':
    case 'open':
    case 'skipped':
      return 'warning';
    case 'blocked':
    case 'failed':
    case 'expired':
    case 'rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  return {
    year: Number.isFinite(y) ? y : new Date().getUTCFullYear(),
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

export function toDateKeyFromParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getMonthGridDays(anchorDateKey: string): {
  gridStart: string;
  gridEnd: string;
  monthStart: string;
  monthEnd: string;
  days: Array<{ dateKey: string; inMonth: boolean; dayNumber: number }>;
} {
  const { year, month } = parseDateKeyParts(anchorDateKey);
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const lastOfMonth = new Date(Date.UTC(year, month, 0));
  const startWeekday = firstOfMonth.getUTCDay(); // 0=Sun
  const monthStart = toDateKeyFromParts(year, month, 1);
  const monthEnd = toDateKeyFromParts(year, month, lastOfMonth.getUTCDate());
  const gridStart = addDaysToDateKey(monthStart, -startWeekday);
  const days: Array<{ dateKey: string; inMonth: boolean; dayNumber: number }> = [];
  for (let i = 0; i < 42; i += 1) {
    const dateKey = addDaysToDateKey(gridStart, i);
    const parts = parseDateKeyParts(dateKey);
    days.push({
      dateKey,
      inMonth: parts.month === month && parts.year === year,
      dayNumber: parts.day,
    });
  }
  const gridEnd = days[days.length - 1]?.dateKey ?? monthEnd;
  return { gridStart, gridEnd, monthStart, monthEnd, days };
}

export function getWeekDays(anchorDateKey: string): string[] {
  const { year, month, day } = parseDateKeyParts(anchorDateKey);
  const d = new Date(Date.UTC(year, month - 1, day));
  const weekday = d.getUTCDay();
  const weekStart = addDaysToDateKey(anchorDateKey, -weekday);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(weekStart, i));
}

export function getFetchRangeForView(
  view: CalendarViewMode,
  anchorDateKey: string,
  bufferDays: number = CALENDAR_DEFAULTS.RANGE_BUFFER_DAYS,
): { from: string; to: string; visibleFrom: string; visibleTo: string } {
  const { year } = parseDateKeyParts(anchorDateKey);
  if (view === 'year') {
    const visibleFrom = `${year}-01-01`;
    const visibleTo = `${year}-12-31`;
    return { from: visibleFrom, to: visibleTo, visibleFrom, visibleTo };
  }
  if (view === 'week') {
    const days = getWeekDays(anchorDateKey);
    const visibleFrom = days[0];
    const visibleTo = days[6];
    return {
      from: addDaysToDateKey(visibleFrom, -bufferDays),
      to: addDaysToDateKey(visibleTo, bufferDays),
      visibleFrom,
      visibleTo,
    };
  }
  if (view === 'day') {
    return {
      from: addDaysToDateKey(anchorDateKey, -bufferDays),
      to: addDaysToDateKey(anchorDateKey, bufferDays),
      visibleFrom: anchorDateKey,
      visibleTo: anchorDateKey,
    };
  }
  if (view === 'agenda') {
    const visibleFrom = addDaysToDateKey(anchorDateKey, -14);
    const visibleTo = addDaysToDateKey(anchorDateKey, 45);
    return {
      from: addDaysToDateKey(visibleFrom, -bufferDays),
      to: addDaysToDateKey(visibleTo, bufferDays),
      visibleFrom,
      visibleTo,
    };
  }
  const monthGrid = getMonthGridDays(anchorDateKey);
  return {
    from: addDaysToDateKey(monthGrid.gridStart, -bufferDays),
    to: addDaysToDateKey(monthGrid.gridEnd, bufferDays),
    visibleFrom: monthGrid.gridStart,
    visibleTo: monthGrid.gridEnd,
  };
}

export function shiftAnchorDate(
  view: CalendarViewMode,
  anchorDateKey: string,
  delta: -1 | 1,
): string {
  const { year, month, day } = parseDateKeyParts(anchorDateKey);
  if (view === 'year') {
    return toDateKeyFromParts(year + delta, 1, 1);
  }
  if (view === 'week') {
    return addDaysToDateKey(anchorDateKey, delta * 7);
  }
  if (view === 'day') {
    return addDaysToDateKey(anchorDateKey, delta);
  }
  if (view === 'agenda') {
    return addDaysToDateKey(anchorDateKey, delta * 30);
  }
  const target = new Date(Date.UTC(year, month - 1 + delta, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return toDateKeyFromParts(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
    Math.min(day, lastDay),
  );
}

export function formatReadableDateKey(
  dateKey: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  },
): string {
  const { year, month, day } = parseDateKeyParts(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(dt);
}

export function formatViewHeading(view: CalendarViewMode, anchorDateKey: string): string {
  const { year, month } = parseDateKeyParts(anchorDateKey);
  if (view === 'year') {
    return String(year);
  }
  if (view === 'day') {
    return formatReadableDateKey(anchorDateKey, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (view === 'week') {
    const days = getWeekDays(anchorDateKey);
    const startLabel = formatReadableDateKey(days[0], { month: 'short', day: 'numeric' });
    const endLabel = formatReadableDateKey(days[6], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `${startLabel} – ${endLabel}`;
  }
  if (view === 'agenda') {
    const start = formatReadableDateKey(addDaysToDateKey(anchorDateKey, -14), {
      month: 'short',
      day: 'numeric',
    });
    const end = formatReadableDateKey(addDaysToDateKey(anchorDateKey, 45), {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `Agenda · ${start} – ${end}`;
  }
  const dt = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function groupEventsByDateKey(
  events: CalendarEventDto[],
  visibleFrom?: string,
  visibleTo?: string,
): Map<string, CalendarEventDto[]> {
  const map = new Map<string, CalendarEventDto[]>();
  for (const ev of events) {
    const start = ev.date;
    const end = ev.endDate && ev.endDate >= start ? ev.endDate : start;
    const clampedStart = visibleFrom && start < visibleFrom ? visibleFrom : start;
    const clampedEnd = visibleTo && end > visibleTo ? visibleTo : end;
    let cursor = clampedStart;
    let guard = 0;
    while (cursor <= clampedEnd && guard < 45) {
      const list = map.get(cursor) ?? [];
      list.push(ev);
      map.set(cursor, list);
      cursor = addDaysToDateKey(cursor, 1);
      guard += 1;
    }
  }
  return map;
}

export function getHighlightSegments(
  text: string,
  query: string,
): Array<{ text: string; match: boolean }> {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const segments: Array<{ text: string; match: boolean }> = [];
  let cursor = 0;
  while (cursor < text.length) {
    const idx = lower.indexOf(qLower, cursor);
    if (idx === -1) {
      segments.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: text.slice(cursor, idx), match: false });
    }
    segments.push({ text: text.slice(idx, idx + q.length), match: true });
    cursor = idx + q.length;
  }
  return segments;
}

export const WEEKDAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
] as const;
