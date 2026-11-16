import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { DEFAULT_EXPERIENCE_ITEMS, ExperienceItemModel } from '@/models/experience.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawExperienceLike {
  _id?: unknown;
  id?: string;
  company?: string;
  role?: string;
  location?: string;
  start?: Date | string;
  end?: Date | string | null;
  summary?: string;
  technologies?: Array<{ name?: string }>;
  promotions?: Array<{ level?: string; date?: string; note?: string }>;
  companyUrl?: string;
  status?: string;
  visible?: boolean;
}

export function mapExperienceToCalendarEvents(
  doc: RawExperienceLike,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto[] {
  const isPublic = (doc.status ?? 'published') === 'published' && doc.visible !== false;
  if (visibility === 'public' && !isPublic) return [];

  const events: CalendarEventDto[] = [];
  const meta = CALENDAR_EVENT_TYPE_META.experience;
  const id = String(doc._id ?? doc.id ?? `${doc.company ?? 'exp'}_${doc.role ?? ''}`);
  const tags = Array.isArray(doc.technologies)
    ? doc.technologies.map((t) => String(t.name ?? '')).filter(Boolean).slice(0, 6)
    : [];

  const startKey = toDateKeyInTz(doc.start, timezone);
  if (startKey) {
    events.push({
      id: `experience:${id}:start`,
      type: 'experience',
      title: `Joined ${doc.company ?? 'Organization'} — ${doc.role ?? 'Engineer'}`,
      subtitle: doc.location ? `${doc.role ?? 'Role'} · ${doc.location}` : String(doc.summary ?? '').slice(0, 140),
      description: String(doc.summary ?? ''),
      date: startKey,
      endDate: null,
      allDay: true,
      timestamp: doc.start instanceof Date ? doc.start.toISOString() : String(doc.start ?? ''),
      status: (doc.status ?? 'published') === 'published' ? 'published' : 'draft',
      colorKey: meta.colorKey,
      iconKey: meta.iconKey,
      tags,
      url: visibility === 'public' ? '/#experience' : ADMIN_ROUTES.SECTION('experience'),
      externalUrl: doc.companyUrl && doc.companyUrl.startsWith('http') ? doc.companyUrl : null,
      sourceModel: 'ExperienceItem',
      sourceId: id,
      isPublic,
      editable: false,
      needsAttention: false,
      meta: { company: doc.company ?? null, role: doc.role ?? null },
    });
  }

  if (Array.isArray(doc.promotions)) {
    doc.promotions.forEach((promo, idx) => {
      const promoKey = toDateKeyInTz(promo.date, timezone);
      if (!promoKey) return;
      events.push({
        id: `experience:${id}:promo:${idx}`,
        type: 'experience',
        title: `Promoted to ${promo.level ?? 'Next Level'} at ${doc.company ?? ''}`.trim(),
        subtitle: promo.note || `Career milestone at ${doc.company ?? ''}`,
        description: promo.note || '',
        date: promoKey,
        endDate: null,
        allDay: true,
        timestamp: null,
        status: (doc.status ?? 'published') === 'published' ? 'published' : 'draft',
        colorKey: meta.colorKey,
        iconKey: meta.iconKey,
        tags,
        url: visibility === 'public' ? '/#experience' : ADMIN_ROUTES.SECTION('experience'),
        externalUrl: doc.companyUrl && doc.companyUrl.startsWith('http') ? doc.companyUrl : null,
        sourceModel: 'ExperienceItem',
        sourceId: id,
        isPublic,
        editable: false,
        needsAttention: false,
        meta: { company: doc.company ?? null, promotion: promo.level ?? null },
      });
    });
  }

  return events;
}

export const experienceCalendarAdapter: CalendarSourceAdapter = {
  id: 'experience',
  eventType: 'experience',
  sourceModel: 'ExperienceItem',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    let rows: RawExperienceLike[];
    if (!isDatabaseConfigured()) {
      rows = DEFAULT_EXPERIENCE_ITEMS as unknown as RawExperienceLike[];
    } else {
      await connectDB();
      const filter =
        ctx.visibility === 'public' ? { status: 'published', visible: true } : {};
      rows = (await ExperienceItemModel.find(filter)
        .select('company role location start end summary technologies promotions companyUrl status visible')
        .lean()) as unknown as RawExperienceLike[];
      if (rows.length === 0) {
        rows = DEFAULT_EXPERIENCE_ITEMS as unknown as RawExperienceLike[];
      }
    }

    const mapped: CalendarEventDto[] = [];
    for (const row of rows) {
      const items = mapExperienceToCalendarEvents(row, ctx.timezone, ctx.visibility);
      for (const evt of items) {
        if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
        mapped.push(evt);
      }
    }
    return mapped;
  },
};
