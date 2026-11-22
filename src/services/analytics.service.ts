import { TRACK_EVENT_LABELS, TRACK_EVENT_TYPES, type TrackEventType } from '@/constants/system';
import { buildAnalyticsCsv } from '@/lib/system/helpers';
import { systemRepository } from '@/repositories/system.repository';
import type { AnalyticsDateQuery, DetailedAnalyticsDto } from '@/types/system';

function resolveRange(query: AnalyticsDateQuery): { fromDate: Date; toDate: Date } {
  const now = new Date();
  let toDate = query.to && !Number.isNaN(Date.parse(query.to)) ? new Date(query.to) : now;
  toDate = new Date(
    Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate(), 23, 59, 59, 999),
  );

  let fromDate: Date;
  if (query.from && !Number.isNaN(Date.parse(query.from))) {
    const parsed = new Date(query.from);
    fromDate = new Date(
      Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 0, 0, 0, 0),
    );
  } else {
    const days = Math.max(1, Math.min(365, query.days || 30));
    fromDate = new Date(toDate.getTime() - (days - 1) * 86_400_000);
    fromDate.setUTCHours(0, 0, 0, 0);
  }

  if (fromDate > toDate) {
    fromDate = new Date(toDate.getTime() - 29 * 86_400_000);
    fromDate.setUTCHours(0, 0, 0, 0);
  }

  return { fromDate, toDate };
}

export const analyticsService = {
  async getDetailed(query: AnalyticsDateQuery): Promise<DetailedAnalyticsDto> {
    const { fromDate, toDate } = resolveRange(query);
    const rows = await systemRepository.listTracksInRange(fromDate, toDate, query.eventType);

    const uniqueVisitorsSet = new Set<string>();
    const pageStats = new Map<string, { views: number; visitors: Set<string> }>();
    const referrerMap = new Map<string, number>();
    const countryMap = new Map<string, number>();
    const deviceMap = new Map<string, number>();
    const eventCounts = new Map<TrackEventType, number>(
      TRACK_EVENT_TYPES.map((type) => [type, 0]),
    );
    const dailyMap = new Map<
      string,
      { pageViews: number; events: number; visitors: Set<string> }
    >();

    // Seed every date bucket in range so charts never show broken gaps
    const cursor = new Date(fromDate);
    while (cursor <= toDate) {
      const key = cursor.toISOString().slice(0, 10);
      dailyMap.set(key, { pageViews: 0, events: 0, visitors: new Set() });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    for (const row of rows) {
      uniqueVisitorsSet.add(row.ipHash);
      eventCounts.set(row.eventType, (eventCounts.get(row.eventType) ?? 0) + 1);

      const dayKey = row.createdAt.toISOString().slice(0, 10);
      const dayBucket = dailyMap.get(dayKey);
      if (dayBucket) {
        if (row.eventType === 'page_view') dayBucket.pageViews += 1;
        else dayBucket.events += 1;
        dayBucket.visitors.add(row.ipHash);
      }

      if (row.eventType === 'page_view') {
        const p = pageStats.get(row.path) ?? { views: 0, visitors: new Set() };
        p.views += 1;
        p.visitors.add(row.ipHash);
        pageStats.set(row.path, p);
      }

      const refHost = row.referrerHost || 'Direct / None';
      referrerMap.set(refHost, (referrerMap.get(refHost) ?? 0) + 1);

      const country = row.country || 'Unknown';
      countryMap.set(country, (countryMap.get(country) ?? 0) + 1);

      deviceMap.set(row.deviceType, (deviceMap.get(row.deviceType) ?? 0) + 1);
    }

    const totalRows = rows.length;
    const dailySeries = Array.from(dailyMap.entries()).map(([date, bucket]) => ({
      date,
      pageViews: bucket.pageViews,
      events: bucket.events,
      uniqueVisitors: bucket.visitors.size,
    }));

    const topPages = Array.from(pageStats.entries())
      .map(([path, stat]) => ({
        path,
        views: stat.views,
        uniqueVisitors: stat.visitors.size,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 15);

    const referrers = Array.from(referrerMap.entries())
      .map(([host, count]) => ({ host, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const countries = Array.from(countryMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const devices = ['desktop', 'mobile', 'tablet'].map((device) => {
      const count = deviceMap.get(device) ?? 0;
      return {
        device,
        count,
        percentage: totalRows > 0 ? Math.round((count / totalRows) * 100) : 0,
      };
    });

    const eventsBreakdown = TRACK_EVENT_TYPES.map((eventType) => ({
      eventType,
      label: TRACK_EVENT_LABELS[eventType],
      count: eventCounts.get(eventType) ?? 0,
    }));

    const recentEvents = rows.slice(0, 40).map((r) => ({
      id: r.id,
      eventType: r.eventType,
      path: r.path,
      country: r.country,
      deviceType: r.deviceType,
      referrerHost: r.referrerHost,
      ipHash: r.ipHash.slice(0, 12),
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      from: fromDate.toISOString().slice(0, 10),
      to: toDate.toISOString().slice(0, 10),
      totals: {
        pageViews: eventCounts.get('page_view') ?? 0,
        uniqueVisitors: uniqueVisitorsSet.size,
        resumeDownloads: eventCounts.get('resume_download') ?? 0,
        projectOpens: eventCounts.get('project_open') ?? 0,
        contactSubmits: eventCounts.get('contact_submit') ?? 0,
        totalEvents: totalRows,
      },
      dailySeries,
      topPages,
      referrers,
      countries,
      devices,
      eventsBreakdown,
      recentEvents,
    };
  },

  async exportCsv(query: AnalyticsDateQuery): Promise<{ csv: string; filename: string }> {
    const { fromDate, toDate } = resolveRange(query);
    const rows = await systemRepository.listTracksInRange(fromDate, toDate, query.eventType);

    const csv = buildAnalyticsCsv(
      rows.map((r) => ({
        createdAt: r.createdAt.toISOString(),
        eventType: r.eventType,
        path: r.path,
        country: r.country,
        deviceType: r.deviceType,
        referrerHost: r.referrerHost,
        ipHash: r.ipHash.slice(0, 16),
      })),
    );

    const filename = `analytics-${fromDate.toISOString().slice(0, 10)}-to-${toDate.toISOString().slice(0, 10)}.csv`;
    return { csv, filename };
  },
};
