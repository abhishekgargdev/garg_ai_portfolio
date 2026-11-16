import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { CronRunModel } from '@/models/cron-run.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawCronRunLike {
  _id?: unknown;
  id?: string;
  jobName?: string;
  status?: string;
  ranAt?: Date | string;
  durationMs?: number;
  summary?: string;
  errorCount?: number;
  lastError?: string | null;
}

export function mapCronRunToCalendarEvent(
  doc: RawCronRunLike,
  timezone: string,
): CalendarEventDto | null {
  const dateKey = toDateKeyInTz(doc.ranAt, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? '');
  const meta = CALENDAR_EVENT_TYPE_META.cron;
  const isFailure = doc.status === 'failed' || Number(doc.errorCount ?? 0) > 0;
  const isWarning = doc.status === 'partial';

  return {
    id: `cron:${id}`,
    type: 'cron',
    title: `Cron: ${doc.jobName ?? 'daily'} (${doc.status ?? 'success'})`,
    subtitle:
      doc.summary ||
      doc.lastError ||
      `Completed in ${Math.round(Number(doc.durationMs ?? 0))}ms`,
    description: doc.lastError ? `${doc.summary ?? ''}\nError: ${doc.lastError}` : doc.summary ?? '',
    date: dateKey,
    endDate: null,
    allDay: false,
    timestamp: doc.ranAt instanceof Date ? doc.ranAt.toISOString() : String(doc.ranAt ?? ''),
    status: isFailure ? 'failed' : isWarning ? 'warning' : 'completed',
    colorKey: isFailure ? 'rose' : isWarning ? 'amber' : meta.colorKey,
    iconKey: meta.iconKey,
    tags: [String(doc.jobName ?? 'daily')],
    url: ADMIN_ROUTES.CONNECTIONS,
    externalUrl: null,
    sourceModel: 'CronRun',
    sourceId: id,
    isPublic: false,
    editable: false,
    needsAttention: isFailure || isWarning,
    meta: {
      durationMs: Number(doc.durationMs ?? 0),
      errorCount: Number(doc.errorCount ?? 0),
    },
  };
}

/**
 * Admin-only adapter for automated cron job runs. Never executed for public visibility.
 */
export const cronCalendarAdapter: CalendarSourceAdapter = {
  id: 'cron-runs',
  eventType: 'cron',
  sourceModel: 'CronRun',
  internalOnly: true,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    if (ctx.visibility !== 'admin') return [];
    if (!isDatabaseConfigured()) return [];

    await connectDB();
    const docs = (await CronRunModel.find({
      ranAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc },
    })
      .select('jobName status ranAt durationMs summary errorCount lastError')
      .sort({ ranAt: -1 })
      .limit(120)
      .lean()) as unknown as RawCronRunLike[];

    const mapped: CalendarEventDto[] = [];
    for (const doc of docs) {
      const evt = mapCronRunToCalendarEvent(doc, ctx.timezone);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
