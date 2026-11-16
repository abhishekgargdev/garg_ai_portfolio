import { CELEBRATION_OCCURRENCE_STATUS_LABELS } from '@/constants/celebrations';
import { ADMIN_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { celebrationRepository } from '@/repositories/celebration.repository';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

/**
 * Activity Calendar adapter for CelebrationDay + CelebrationOccurrence:
 * - Admin view shows status badges (Verified, Computed, Manual override, Needs review, Unverified)
 *   and highlights `needs_review` items as needing attention.
 * - Public view shows ONLY verified / computed / manual_override active celebrations.
 * - Sub-observances (e.g., Holika Dahan, Dhanteras) are surfaced as linked sub-events.
 */
export const celebrationCalendarAdapter: CalendarSourceAdapter = {
  id: 'celebrations',
  eventType: 'celebration',
  sourceModel: 'CelebrationOccurrence',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    const publicStatuses: Array<'computed' | 'verified' | 'manual_override'> = [
      'computed',
      'verified',
      'manual_override',
    ];

    const [days, occurrences] = await Promise.all([
      celebrationRepository.listDays({ activeOnly: true }),
      celebrationRepository.listOccurrences({
        fromDate: ctx.from,
        toDate: ctx.to,
        ...(ctx.visibility === 'public' ? { statuses: publicStatuses } : {}),
      }),
    ]);

    const dayMap = new Map(days.map((d) => [d.key, d]));
    const events: CalendarEventDto[] = [];

    for (const occ of occurrences) {
      const day = dayMap.get(occ.celebrationKey);
      if (!day) continue;

      const isPublicSafe =
        occ.status === 'computed' ||
        occ.status === 'verified' ||
        occ.status === 'manual_override';

      if (ctx.visibility === 'public' && !isPublicSafe) {
        continue;
      }

      const statusBadge = CELEBRATION_OCCURRENCE_STATUS_LABELS[occ.status] ?? occ.status;
      const needsAttention = occ.status === 'needs_review' || occ.status === 'unverified';

      if (overlapsDateRange(occ.date, null, ctx.from, ctx.to)) {
        events.push({
          id: `celebration:${day.key}:${occ.year}`,
          type: 'celebration',
          title: day.title,
          subtitle:
            ctx.visibility === 'admin'
              ? `${statusBadge} · ${day.kind} · ${day.summary.slice(0, 95)}`
              : day.summary.slice(0, 130),
          description: day.summary,
          date: occ.date,
          endDate: null,
          allDay: true,
          timestamp: occ.verifiedAt || occ.updatedAt,
          status: occ.status,
          colorKey: occ.status === 'needs_review' ? 'rose' : 'amber',
          iconKey: 'sparkles',
          tags: [day.category, day.kind, ...(ctx.visibility === 'admin' ? [statusBadge] : [])],
          url:
            ctx.visibility === 'admin'
              ? `${ADMIN_ROUTES.CALENDAR_CELEBRATIONS}?key=${encodeURIComponent(day.key)}`
              : PUBLIC_ROUTES.ACTIVITY,
          externalUrl: null,
          sourceModel: 'CelebrationOccurrence',
          sourceId: occ.id,
          isPublic: isPublicSafe,
          editable: ctx.visibility === 'admin',
          needsAttention,
          meta: {
            celebrationKey: day.key,
            kind: day.kind,
            category: day.category,
            verificationStatus: occ.status,
            confidence: occ.confidence,
            lockedByAdmin: occ.lockedByAdmin,
            sourcesCount: occ.sources.length,
          },
        });
      }

      // Surface sub-observances (e.g., Holika Dahan on day - 1) as distinct sub-events
      for (const obs of occ.observanceDates) {
        if (!overlapsDateRange(obs.date, null, ctx.from, ctx.to)) continue;
        events.push({
          id: `celebration:${day.key}:${occ.year}:obs:${obs.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          type: 'celebration',
          title: `${obs.label} (${day.title})`,
          subtitle:
            ctx.visibility === 'admin'
              ? `${statusBadge} · Observance of ${day.title}`
              : `Observance of ${day.title}`,
          description: `Associated observance for ${day.title}.`,
          date: obs.date,
          endDate: null,
          allDay: true,
          timestamp: occ.verifiedAt || occ.updatedAt,
          status: occ.status,
          colorKey: 'violet',
          iconKey: 'sparkles',
          tags: ['observance', day.category],
          url:
            ctx.visibility === 'admin'
              ? `${ADMIN_ROUTES.CALENDAR_CELEBRATIONS}?key=${encodeURIComponent(day.key)}`
              : PUBLIC_ROUTES.ACTIVITY,
          externalUrl: null,
          sourceModel: 'CelebrationOccurrence',
          sourceId: occ.id,
          isPublic: isPublicSafe,
          editable: false,
          needsAttention,
          meta: {
            celebrationKey: day.key,
            isObservance: true,
            parentTitle: day.title,
            verificationStatus: occ.status,
          },
        });
      }
    }

    return events;
  },
};
