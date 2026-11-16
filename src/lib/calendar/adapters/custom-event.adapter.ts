import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { calendarRepository } from '@/repositories/calendar.repository';
import type { CalendarEventDto, CustomCalendarEventRecord } from '@/types/calendar';
import {
  overlapsDateRange,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

export function mapCustomEventToCalendarEvent(
  evt: CustomCalendarEventRecord,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  if (visibility === 'public' && !evt.isPublic) {
    return null;
  }

  const fallbackMeta = CALENDAR_EVENT_TYPE_META[evt.type] ?? CALENDAR_EVENT_TYPE_META.custom;
  const safeExternal = evt.link.startsWith('http') ? evt.link : null;
  const safeInternal = evt.link.startsWith('/') || evt.link.startsWith('#') ? evt.link : '';

  return {
    id: `custom:${evt.id}`,
    type: evt.type === 'learning' && visibility === 'public' ? 'custom' : evt.type,
    title: evt.title,
    subtitle: evt.description ? evt.description.slice(0, 140) : fallbackMeta.shortLabel,
    description: evt.description,
    date: evt.date,
    endDate: evt.endDate,
    allDay: evt.allDay,
    timestamp: evt.createdAt,
    status: evt.isPublic ? 'published' : 'info',
    colorKey: evt.color || fallbackMeta.colorKey,
    iconKey: fallbackMeta.iconKey,
    tags: evt.tags,
    url:
      visibility === 'public'
        ? safeInternal || safeExternal || '/activity'
        : safeInternal || `${ADMIN_ROUTES.CALENDAR}?eventId=${encodeURIComponent(`custom:${evt.id}`)}`,
    externalUrl: safeExternal,
    sourceModel: 'CalendarEvent',
    sourceId: evt.id,
    isPublic: evt.isPublic,
    editable: true,
    needsAttention: false,
    meta: {
      customType: evt.type,
    },
  };
}

export const customEventCalendarAdapter: CalendarSourceAdapter = {
  id: 'custom-events',
  eventType: 'custom',
  sourceModel: 'CalendarEvent',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    const records = await calendarRepository.listEventsInRange({
      from: ctx.from,
      to: ctx.to,
      publicOnly: ctx.visibility === 'public',
    });

    const mapped: CalendarEventDto[] = [];
    for (const rec of records) {
      const dto = mapCustomEventToCalendarEvent(rec, ctx.visibility);
      if (!dto) continue;
      if (!overlapsDateRange(dto.date, dto.endDate, ctx.from, ctx.to)) continue;
      mapped.push(dto);
    }
    return mapped;
  },
};
