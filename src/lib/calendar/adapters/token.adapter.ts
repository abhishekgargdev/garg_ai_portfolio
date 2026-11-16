import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { ConnectedAccountModel } from '@/models/connected-account.model';
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

interface RawConnectedAccountLike {
  _id?: unknown;
  id?: string;
  provider?: string;
  email?: string;
  name?: string;
  status?: string;
  accessTokenExpiresAt?: Date | string | null;
  refreshTokenExpiresAt?: Date | string | null;
  lastError?: string | null;
}

export function mapTokenExpiryToCalendarEvent(
  doc: RawConnectedAccountLike,
  timezone: string,
): CalendarEventDto | null {
  const expiry = doc.refreshTokenExpiresAt ?? doc.accessTokenExpiresAt;
  const dateKey = toDateKeyInTz(expiry, timezone);
  if (!dateKey) return null;

  const id = String(doc._id ?? doc.id ?? '');
  const meta = CALENDAR_EVENT_TYPE_META.token;
  const label = doc.name || doc.email || doc.provider || 'Account';
  const needsReconnect =
    doc.status === 'needs_reconnect' || doc.status === 'expired' || doc.status === 'error';

  return {
    id: `token:${id}`,
    type: 'token',
    title: `${String(doc.provider ?? 'OAuth').toUpperCase()} Token Expiry — ${label}`,
    subtitle: needsReconnect
      ? doc.lastError || 'Reconnect required to restore automation'
      : 'Scheduled OAuth token expiry date',
    description: doc.lastError || `Connection status: ${doc.status ?? 'active'}`,
    date: dateKey,
    endDate: null,
    allDay: true,
    timestamp: expiry instanceof Date ? expiry.toISOString() : String(expiry ?? ''),
    status: needsReconnect ? 'expired' : 'warning',
    colorKey: meta.colorKey,
    iconKey: meta.iconKey,
    tags: [String(doc.provider ?? 'oauth'), 'token-health'],
    url: ADMIN_ROUTES.CONNECTIONS,
    externalUrl: null,
    sourceModel: 'ConnectedAccount',
    sourceId: id,
    isPublic: false,
    editable: false,
    needsAttention: true,
    meta: { provider: doc.provider ?? null, accountStatus: doc.status ?? null },
  };
}

/**
 * Admin-only adapter for OAuth token expiry dates. Never executed for public visibility.
 */
export const tokenCalendarAdapter: CalendarSourceAdapter = {
  id: 'token-health',
  eventType: 'token',
  sourceModel: 'ConnectedAccount',
  internalOnly: true,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    if (ctx.visibility !== 'admin') return [];
    if (!isDatabaseConfigured()) return [];

    await connectDB();
    const docs = (await ConnectedAccountModel.find({
      $or: [
        { accessTokenExpiresAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc } },
        { refreshTokenExpiresAt: { $gte: ctx.fromUtc, $lte: ctx.toUtc } },
      ],
    })
      .select('provider email name status accessTokenExpiresAt refreshTokenExpiresAt lastError')
      .lean()) as unknown as RawConnectedAccountLike[];

    const mapped: CalendarEventDto[] = [];
    for (const doc of docs) {
      const evt = mapTokenExpiryToCalendarEvent(doc, ctx.timezone);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
