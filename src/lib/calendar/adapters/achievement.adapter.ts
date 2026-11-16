import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import {
  AchievementItemModel,
  DEFAULT_ACHIEVEMENT_ITEMS,
} from '@/models/achievement.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawAchievementLike {
  _id?: unknown;
  id?: string;
  title?: string;
  description?: string;
  date?: Date | string;
  metric?: { value?: string; label?: string } | null;
  category?: string;
  link?: string;
  status?: string;
  visible?: boolean;
}

export function mapAchievementToCalendarEvent(
  doc: RawAchievementLike,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  const isPublic = (doc.status ?? 'published') === 'published' && doc.visible !== false;
  if (visibility === 'public' && !isPublic) return null;

  const dateKey = toDateKeyInTz(doc.date, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? `${doc.title ?? 'ach'}_${dateKey}`);
  const meta = CALENDAR_EVENT_TYPE_META.achievement;
  const metricText =
    doc.metric?.value && doc.metric?.label
      ? `${doc.metric.value} ${doc.metric.label}`
      : '';
  const subtitle = metricText
    ? `${metricText} · ${String(doc.description ?? '').slice(0, 100)}`
    : String(doc.description ?? '').slice(0, 140);

  return {
    id: `achievement:${id}`,
    type: 'achievement',
    title: String(doc.title ?? 'Achievement'),
    subtitle,
    description: String(doc.description ?? ''),
    date: dateKey,
    endDate: null,
    allDay: true,
    timestamp: doc.date instanceof Date ? doc.date.toISOString() : String(doc.date ?? ''),
    status: (doc.status ?? 'published') === 'published' ? 'published' : 'draft',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: doc.category ? [String(doc.category)] : [],
    url: visibility === 'public' ? '/#achievements' : ADMIN_ROUTES.SECTION('achievements'),
    externalUrl: doc.link && doc.link.startsWith('http') ? doc.link : null,
    sourceModel: 'AchievementItem',
    sourceId: id,
    isPublic,
    editable: false,
    needsAttention: false,
    meta: { category: doc.category ?? null },
  };
}

export const achievementCalendarAdapter: CalendarSourceAdapter = {
  id: 'achievements',
  eventType: 'achievement',
  sourceModel: 'AchievementItem',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    let rows: RawAchievementLike[];
    if (!isDatabaseConfigured()) {
      rows = DEFAULT_ACHIEVEMENT_ITEMS as unknown as RawAchievementLike[];
    } else {
      await connectDB();
      const filter: Record<string, unknown> = {
        date: { $gte: ctx.fromUtc, $lte: ctx.toUtc },
        ...(ctx.visibility === 'public' ? { status: 'published', visible: true } : {}),
      };
      rows = (await AchievementItemModel.find(filter)
        .select('title description date metric category link status visible')
        .lean()) as unknown as RawAchievementLike[];
      if (rows.length === 0) {
        rows = DEFAULT_ACHIEVEMENT_ITEMS as unknown as RawAchievementLike[];
      }
    }

    const mapped: CalendarEventDto[] = [];
    for (const row of rows) {
      const evt = mapAchievementToCalendarEvent(row, ctx.timezone, ctx.visibility);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
