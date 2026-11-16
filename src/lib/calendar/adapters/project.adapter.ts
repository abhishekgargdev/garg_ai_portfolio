import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import sampleProjectsRaw from '@/data/samples/projects.json';
import { ProjectModel } from '@/models/project.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawProjectLike {
  _id?: unknown;
  id?: string;
  title?: string;
  slug?: string;
  tagline?: string;
  overview?: string;
  startDate?: string;
  endDate?: string | null;
  tags?: string[];
  status?: string;
  visible?: boolean;
  projectUrl?: string | null;
  createdAt?: Date | string;
}

export function mapProjectToCalendarEvent(
  doc: RawProjectLike,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  const isPublic = doc.status === 'published' && doc.visible !== false;
  if (visibility === 'public' && !isPublic) return null;

  const dateKey =
    toDateKeyInTz(doc.startDate, timezone) ?? toDateKeyInTz(doc.createdAt, timezone);
  if (!dateKey) return null;

  const rawEnd = toDateKeyInTz(doc.endDate, timezone);
  const endDate = rawEnd && rawEnd >= dateKey && rawEnd !== dateKey ? rawEnd : null;
  const id = String(doc._id ?? doc.id ?? doc.slug ?? '');
  const slug = String(doc.slug ?? '');
  const meta = CALENDAR_EVENT_TYPE_META.project;

  return {
    id: `project:${id}`,
    type: 'project',
    title: String(doc.title ?? 'Untitled Project'),
    subtitle: String(doc.tagline ?? '').slice(0, 140),
    description: String(doc.overview ?? '').slice(0, 400),
    date: dateKey,
    endDate,
    allDay: true,
    timestamp: null,
    status: doc.status === 'published' ? 'published' : 'draft',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.isArray(doc.tags) ? doc.tags.map(String).slice(0, 8) : [],
    url:
      visibility === 'public'
        ? slug
          ? PUBLIC_ROUTES.PROJECT_DETAIL(slug)
          : PUBLIC_ROUTES.PROJECTS
        : ADMIN_ROUTES.SECTION('projects'),
    externalUrl: doc.projectUrl || null,
    sourceModel: 'Project',
    sourceId: id,
    isPublic,
    editable: false,
    needsAttention: false,
    meta: { slug },
  };
}

export const projectCalendarAdapter: CalendarSourceAdapter = {
  id: 'projects',
  eventType: 'project',
  sourceModel: 'Project',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    let rows: RawProjectLike[];
    if (!isDatabaseConfigured()) {
      rows = sampleProjectsRaw as unknown as RawProjectLike[];
    } else {
      await connectDB();
      const filter =
        ctx.visibility === 'public' ? { status: 'published', visible: true } : {};
      rows = (await ProjectModel.find(filter)
        .select('title slug tagline overview startDate endDate tags status visible projectUrl createdAt')
        .lean()) as unknown as RawProjectLike[];
      if (rows.length === 0) {
        rows = sampleProjectsRaw as unknown as RawProjectLike[];
      }
    }

    const mapped: CalendarEventDto[] = [];
    for (const row of rows) {
      const evt = mapProjectToCalendarEvent(row, ctx.timezone, ctx.visibility);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
