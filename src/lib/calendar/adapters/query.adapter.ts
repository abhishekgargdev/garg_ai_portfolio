import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { QueryModel } from '@/models/query.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawQueryLike {
  _id?: unknown;
  id?: string;
  name?: string;
  subject?: string;
  message?: string;
  status?: string;
  tags?: string[];
  createdAt?: Date | string;
}

export function mapQueryToCalendarEvent(
  doc: RawQueryLike,
  timezone: string,
): CalendarEventDto | null {
  const dateKey = toDateKeyInTz(doc.createdAt, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? '');
  const meta = CALENDAR_EVENT_TYPE_META.query;
  const status = doc.status === 'new' ? 'new' : doc.status === 'replied' ? 'resolved' : 'open';

  return {
    id: `query:${id}`,
    type: 'query',
    title: `Inquiry from ${doc.name ?? 'Visitor'} (${doc.subject ?? 'General'})`,
    subtitle: String(doc.message ?? '').replace(/\s+/g, ' ').slice(0, 130),
    description: String(doc.message ?? '').slice(0, 400),
    date: dateKey,
    endDate: null,
    allDay: false,
    timestamp: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt ?? ''),
    status,
    colorKey: status === 'new' ? 'amber' : meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.isArray(doc.tags) ? doc.tags.map(String).slice(0, 6) : [],
    url: ADMIN_ROUTES.QUERY_DETAIL(id),
    externalUrl: null,
    sourceModel: 'Query',
    sourceId: id,
    isPublic: false,
    editable: false,
    needsAttention: status === 'new',
    meta: { subject: doc.subject ?? null },
  };
}

/**
 * Admin-only adapter for contact queries. Never executed for public visibility.
 */
export const queryCalendarAdapter: CalendarSourceAdapter = {
  id: 'queries',
  eventType: 'query',
  sourceModel: 'Query',
  internalOnly: true,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    if (ctx.visibility !== 'admin') return [];
    if (!isDatabaseConfigured()) return [];

    await connectDB();
    const docs = (await QueryModel.find({
      createdAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc },
      blocked: { $ne: true },
    })
      .select('name subject message status tags createdAt')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean()) as unknown as RawQueryLike[];

    const mapped: CalendarEventDto[] = [];
    for (const doc of docs) {
      const evt = mapQueryToCalendarEvent(doc, ctx.timezone);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
