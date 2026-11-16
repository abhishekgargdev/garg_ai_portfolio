import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { ChatConversationModel } from '@/models/chat-conversation.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawChatLike {
  _id?: unknown;
  id?: string;
  firstQuestionSnippet?: string;
  summary?: string;
  messageCount?: number;
  flagged?: boolean;
  tags?: string[];
  status?: string;
  startedAt?: Date | string;
  createdAt?: Date | string;
}

export function mapChatToCalendarEvent(
  doc: RawChatLike,
  timezone: string,
): CalendarEventDto | null {
  const dateKey = toDateKeyInTz(doc.startedAt ?? doc.createdAt, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? '');
  const meta = CALENDAR_EVENT_TYPE_META.chat;
  const count = Number(doc.messageCount ?? 0);

  return {
    id: `chat:${id}`,
    type: 'chat',
    title: doc.flagged
      ? `Flagged Chatbot Session (${count} msgs)`
      : `Visitor Chat (${count} msgs)`,
    subtitle: String(doc.summary || doc.firstQuestionSnippet || 'Portfolio AI conversation').slice(
      0,
      130,
    ),
    description: String(doc.summary || doc.firstQuestionSnippet || ''),
    date: dateKey,
    endDate: null,
    allDay: false,
    timestamp:
      doc.startedAt instanceof Date
        ? doc.startedAt.toISOString()
        : String(doc.startedAt ?? doc.createdAt ?? ''),
    status: doc.flagged ? 'warning' : doc.status === 'closed' ? 'completed' : 'open',
    colorKey: doc.flagged ? 'amber' : meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.isArray(doc.tags) ? doc.tags.map(String).slice(0, 6) : [],
    url: `${ADMIN_ROUTES.CHATS}?conversationId=${encodeURIComponent(id)}`,
    externalUrl: null,
    sourceModel: 'ChatConversation',
    sourceId: id,
    isPublic: false,
    editable: false,
    needsAttention: Boolean(doc.flagged),
    meta: { messageCount: count },
  };
}

/**
 * Admin-only adapter for visitor chatbot sessions. Never executed for public visibility.
 */
export const chatCalendarAdapter: CalendarSourceAdapter = {
  id: 'chats',
  eventType: 'chat',
  sourceModel: 'ChatConversation',
  internalOnly: true,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    if (ctx.visibility !== 'admin') return [];
    if (!isDatabaseConfigured()) return [];

    await connectDB();
    const docs = (await ChatConversationModel.find({
      startedAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc },
    })
      .select('firstQuestionSnippet summary messageCount flagged tags status startedAt createdAt')
      .sort({ startedAt: -1 })
      .limit(150)
      .lean()) as unknown as RawChatLike[];

    const mapped: CalendarEventDto[] = [];
    for (const doc of docs) {
      const evt = mapChatToCalendarEvent(doc, ctx.timezone);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
