import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { LearningLogModel } from '@/models/learning-log.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawLearningLogLike {
  _id?: unknown;
  id?: string;
  dateKey?: string;
  streakDays?: number;
  topics?: Array<{
    id?: string;
    title?: string;
    category?: string;
    estimatedMinutes?: number;
    status?: string;
  }>;
}

export function mapLearningLogToCalendarEvent(doc: RawLearningLogLike): CalendarEventDto | null {
  const dateKey = typeof doc.dateKey === 'string' ? doc.dateKey : null;
  if (!dateKey) return null;

  const topics = Array.isArray(doc.topics) ? doc.topics : [];
  const completedCount = topics.filter((t) => t.status === 'done').length;
  const totalMinutes = topics.reduce((sum, t) => sum + (Number(t.estimatedMinutes) || 0), 0);
  const id = String(doc._id ?? doc.id ?? dateKey);
  const meta = CALENDAR_EVENT_TYPE_META.learning;

  return {
    id: `learning:${id}`,
    type: 'learning',
    title:
      topics.length > 0
        ? `Learning Session: ${completedCount}/${topics.length} topics (${totalMinutes}m)`
        : 'Daily Learning Log',
    subtitle: topics
      .map((t) => t.title)
      .filter(Boolean)
      .slice(0, 3)
      .join(' · ') || `Streak: ${doc.streakDays ?? 0} days`,
    description: topics
      .map((t) => `• ${t.title ?? 'Topic'} (${t.status ?? 'pending'})`)
      .join('\n'),
    date: dateKey,
    endDate: null,
    allDay: true,
    timestamp: null,
    status: completedCount === topics.length && topics.length > 0 ? 'completed' : 'open',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.from(
      new Set(topics.map((t) => String(t.category ?? '')).filter(Boolean)),
    ).slice(0, 6),
    url: ADMIN_ROUTES.LEARNING,
    externalUrl: null,
    sourceModel: 'LearningLog',
    sourceId: id,
    isPublic: false,
    editable: false,
    needsAttention: false,
    meta: {
      streakDays: doc.streakDays ?? 0,
      completedCount,
      totalTopics: topics.length,
    },
  };
}

/**
 * Admin-only adapter for daily learning logs. Never executed for public visibility.
 */
export const learningCalendarAdapter: CalendarSourceAdapter = {
  id: 'learning-logs',
  eventType: 'learning',
  sourceModel: 'LearningLog',
  internalOnly: true,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    if (ctx.visibility !== 'admin') return [];
    if (!isDatabaseConfigured()) return [];

    await connectDB();
    const docs = (await LearningLogModel.find({
      dateKey: { $gte: ctx.from, $lte: ctx.to },
    })
      .select('dateKey streakDays topics')
      .sort({ dateKey: -1 })
      .limit(200)
      .lean()) as unknown as RawLearningLogLike[];

    const mapped: CalendarEventDto[] = [];
    for (const doc of docs) {
      const evt = mapLearningLogToCalendarEvent(doc);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
