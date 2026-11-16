import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { DEFAULT_JOURNEY_ITEMS, JourneyItemModel } from '@/models/journey.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawJourneyLike {
  _id?: unknown;
  id?: string;
  period?: string;
  title?: string;
  story?: string;
  milestoneType?: string;
  tags?: string[];
  status?: string;
  visible?: boolean;
  createdAt?: Date | string;
}

function parseJourneyPeriodToDateKey(period: string | undefined): string | null {
  if (!period) return null;
  const isoMatch = period.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const ymMatch = period.match(/(\d{4})-(\d{2})/);
  if (ymMatch) return `${ymMatch[1]}-${ymMatch[2]}-01`;
  const yearMatch = period.match(/\b(19|20)\d{2}\b/);
  if (yearMatch) return `${yearMatch[0]}-01-01`;
  return null;
}

export function mapJourneyToCalendarEvent(
  doc: RawJourneyLike,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  const isPublic = (doc.status ?? 'published') === 'published' && doc.visible !== false;
  if (visibility === 'public' && !isPublic) return null;

  const dateKey =
    parseJourneyPeriodToDateKey(doc.period) ?? toDateKeyInTz(doc.createdAt, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? `${doc.title ?? 'journey'}_${dateKey}`);
  const meta = CALENDAR_EVENT_TYPE_META.journey;

  return {
    id: `journey:${id}`,
    type: 'journey',
    title: String(doc.title ?? 'Journey Milestone'),
    subtitle: doc.period ? `${doc.period} · ${doc.milestoneType ?? 'Milestone'}` : String(doc.story ?? '').slice(0, 120),
    description: String(doc.story ?? '').slice(0, 400),
    date: dateKey,
    endDate: null,
    allDay: true,
    timestamp: null,
    status: (doc.status ?? 'published') === 'published' ? 'published' : 'draft',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.isArray(doc.tags) ? doc.tags.map(String).slice(0, 8) : [],
    url: visibility === 'public' ? '/#journey' : ADMIN_ROUTES.SECTION('journey'),
    externalUrl: null,
    sourceModel: 'JourneyItem',
    sourceId: id,
    isPublic,
    editable: false,
    needsAttention: false,
    meta: { period: doc.period ?? null, milestoneType: doc.milestoneType ?? null },
  };
}

export const journeyCalendarAdapter: CalendarSourceAdapter = {
  id: 'journey',
  eventType: 'journey',
  sourceModel: 'JourneyItem',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    let rows: RawJourneyLike[];
    if (!isDatabaseConfigured()) {
      rows = DEFAULT_JOURNEY_ITEMS as unknown as RawJourneyLike[];
    } else {
      await connectDB();
      const filter =
        ctx.visibility === 'public' ? { status: 'published', visible: true } : {};
      rows = (await JourneyItemModel.find(filter)
        .select('period title story milestoneType tags status visible createdAt')
        .lean()) as unknown as RawJourneyLike[];
      if (rows.length === 0) {
        rows = DEFAULT_JOURNEY_ITEMS as unknown as RawJourneyLike[];
      }
    }

    const mapped: CalendarEventDto[] = [];
    for (const row of rows) {
      const evt = mapJourneyToCalendarEvent(row, ctx.timezone, ctx.visibility);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
