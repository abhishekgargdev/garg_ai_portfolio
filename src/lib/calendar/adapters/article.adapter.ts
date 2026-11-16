import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { ArticleModel, DEFAULT_ARTICLES } from '@/models/article.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawArticleLike {
  _id?: unknown;
  id?: string;
  title?: string;
  slug?: string;
  excerpt?: string;
  tags?: string[];
  category?: string;
  status?: string;
  visible?: boolean;
  publishedAt?: Date | string | null;
  linkedinUrl?: string | null;
  createdAt?: Date | string;
}

export function mapArticleToCalendarEvent(
  doc: RawArticleLike,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  const isPublic = doc.status === 'published' && doc.visible !== false;
  if (visibility === 'public' && !isPublic) return null;

  const dateKey =
    toDateKeyInTz(doc.publishedAt, timezone) ?? toDateKeyInTz(doc.createdAt, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? doc.slug ?? '');
  const slug = String(doc.slug ?? '');
  const meta = CALENDAR_EVENT_TYPE_META.article;

  return {
    id: `article:${id}`,
    type: 'article',
    title: String(doc.title ?? 'Untitled Article'),
    subtitle: String(doc.excerpt ?? '').slice(0, 140),
    description: String(doc.excerpt ?? ''),
    date: dateKey,
    endDate: null,
    allDay: true,
    timestamp:
      doc.publishedAt instanceof Date
        ? doc.publishedAt.toISOString()
        : typeof doc.publishedAt === 'string'
          ? doc.publishedAt
          : null,
    status: doc.status === 'published' ? 'published' : 'draft',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.isArray(doc.tags) ? doc.tags.map(String).slice(0, 8) : [],
    url:
      visibility === 'public'
        ? slug
          ? PUBLIC_ROUTES.ARTICLE_DETAIL(slug)
          : PUBLIC_ROUTES.ARTICLES
        : ADMIN_ROUTES.SECTION('articles'),
    externalUrl: doc.linkedinUrl || null,
    sourceModel: 'Article',
    sourceId: id,
    isPublic,
    editable: false,
    needsAttention: false,
    meta: { slug, category: doc.category ?? null },
  };
}

export const articleCalendarAdapter: CalendarSourceAdapter = {
  id: 'articles',
  eventType: 'article',
  sourceModel: 'Article',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    let rows: RawArticleLike[];
    if (!isDatabaseConfigured()) {
      rows = DEFAULT_ARTICLES as unknown as RawArticleLike[];
    } else {
      await connectDB();
      const filter: Record<string, unknown> =
        ctx.visibility === 'public'
          ? {
              status: 'published',
              visible: { $ne: false },
              $or: [
                { publishedAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc } },
                { publishedAt: null, createdAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc } },
              ],
            }
          : {
              $or: [
                { publishedAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc } },
                { createdAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc } },
              ],
            };
      rows = (await ArticleModel.find(filter)
        .select('title slug excerpt tags category status visible publishedAt linkedinUrl createdAt')
        .lean()) as unknown as RawArticleLike[];
      if (rows.length === 0) {
        rows = DEFAULT_ARTICLES as unknown as RawArticleLike[];
      }
    }

    const mapped: CalendarEventDto[] = [];
    for (const row of rows) {
      const evt = mapArticleToCalendarEvent(row, ctx.timezone, ctx.visibility);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
