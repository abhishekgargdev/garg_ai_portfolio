import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import {
  CertificationItemModel,
  DEFAULT_CERTIFICATION_ITEMS,
} from '@/models/certification.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawCertificationLike {
  _id?: unknown;
  id?: string;
  title?: string;
  issuer?: string;
  issueDate?: Date | string;
  expiryDate?: Date | string | null;
  credentialId?: string;
  credentialUrl?: string;
  skills?: string[];
  status?: string;
  visible?: boolean;
}

export function mapCertificationToCalendarEvent(
  doc: RawCertificationLike,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  const isPublic = (doc.status ?? 'published') === 'published' && doc.visible !== false;
  if (visibility === 'public' && !isPublic) return null;

  const dateKey = toDateKeyInTz(doc.issueDate, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? `${doc.title ?? 'cert'}_${dateKey}`);
  const meta = CALENDAR_EVENT_TYPE_META.certification;

  return {
    id: `certification:${id}`,
    type: 'certification',
    title: String(doc.title ?? 'Certification'),
    subtitle: doc.issuer ? `Issued by ${doc.issuer}` : 'Professional Certification',
    description: doc.credentialId
      ? `Issued by ${doc.issuer ?? 'Verified Issuer'} · Credential ID: ${doc.credentialId}`
      : `Issued by ${doc.issuer ?? 'Verified Issuer'}`,
    date: dateKey,
    endDate: null,
    allDay: true,
    timestamp:
      doc.issueDate instanceof Date ? doc.issueDate.toISOString() : String(doc.issueDate ?? ''),
    status: (doc.status ?? 'published') === 'published' ? 'published' : 'draft',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: Array.isArray(doc.skills) ? doc.skills.map(String).slice(0, 8) : [],
    url: visibility === 'public' ? '/#certifications' : ADMIN_ROUTES.SECTION('certifications'),
    externalUrl:
      doc.credentialUrl && doc.credentialUrl.startsWith('http') ? doc.credentialUrl : null,
    sourceModel: 'CertificationItem',
    sourceId: id,
    isPublic,
    editable: false,
    needsAttention: false,
    meta: { issuer: doc.issuer ?? null },
  };
}

export const certificationCalendarAdapter: CalendarSourceAdapter = {
  id: 'certifications',
  eventType: 'certification',
  sourceModel: 'CertificationItem',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    let rows: RawCertificationLike[];
    if (!isDatabaseConfigured()) {
      rows = DEFAULT_CERTIFICATION_ITEMS as unknown as RawCertificationLike[];
    } else {
      await connectDB();
      const filter: Record<string, unknown> = {
        issueDate: { $gte: ctx.fromUtc, $lte: ctx.toUtc },
        ...(ctx.visibility === 'public' ? { status: 'published', visible: true } : {}),
      };
      rows = (await CertificationItemModel.find(filter)
        .select('title issuer issueDate expiryDate credentialId credentialUrl skills status visible')
        .lean()) as unknown as RawCertificationLike[];
      if (rows.length === 0) {
        rows = DEFAULT_CERTIFICATION_ITEMS as unknown as RawCertificationLike[];
      }
    }

    const mapped: CalendarEventDto[] = [];
    for (const row of rows) {
      const evt = mapCertificationToCalendarEvent(row, ctx.timezone, ctx.visibility);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
