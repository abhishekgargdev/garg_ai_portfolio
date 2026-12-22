'use client';

import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { API_ROUTES } from '@/constants/routes';
import { DASHBOARD_REFRESH_INTERVAL_MS, type AnalyticsRange } from '@/constants/dashboard';
import { useApi } from '@/hooks/use-api';
import { DashboardSkeleton, ErrorState } from '@/components/ui';
import { DashboardGreeting } from './dashboard-greeting';
import { ExecutiveSummaryCard } from './executive-summary-card';
import { KpiCardsGrid } from './kpi-cards-grid';
import { AnalyticsChartsGrid } from './analytics-charts-grid';
import { OverviewInsightsCharts } from './overview-insights-charts';
import { UnreadQueriesWidget } from './unread-queries-widget';
import { LinkedInCalendarWidget } from './linkedin-calendar-widget';
import { AiUsageHealthWidget, CronStatusWidget } from './cron-and-ai-widgets';
import { ContentChecklistWidget, LearningTodayWidget } from './checklist-and-learning-widgets';
import { ConnectionHealthWidget } from '@/components/admin/connections';
import type { DashboardAnalyticsData, DashboardSummaryData } from '@/types/dashboard';

/**
 * Main /admin dashboard view backed by SWR with automatic refresh,
 * range switching (7d / 30d / 90d), loading skeletons, and error recovery.
 */
export function AdminDashboardView() {
  const { mutate: globalMutate } = useSWRConfig();
  const [range, setRange] = useState<AnalyticsRange>('30d');

  const summary = useApi<DashboardSummaryData>(API_ROUTES.ADMIN_DASHBOARD_SUMMARY, {
    refreshInterval: DASHBOARD_REFRESH_INTERVAL_MS,
  });

  const analytics = useApi<DashboardAnalyticsData>(API_ROUTES.ADMIN_ANALYTICS(range), {
    refreshInterval: DASHBOARD_REFRESH_INTERVAL_MS,
    keepPreviousData: true,
  });

  const handleRefreshAll = () => {
    void summary.mutate();
    void analytics.mutate();
    void globalMutate(API_ROUTES.ADMIN_NOTIFICATIONS);
  };

  if (summary.isLoading && !summary.data) {
    return <DashboardSkeleton />;
  }

  if (summary.error && !summary.data) {
    return (
      <ErrorState
        title="Unable to load admin dashboard"
        description={summary.error.message}
        onRetry={handleRefreshAll}
      />
    );
  }

  const data = summary.data;
  if (!data) return null;

  return (
    <div className="space-y-8">
      <DashboardGreeting
        adminName={data.adminName}
        range={range}
        onRangeChange={setRange}
        onRefresh={handleRefreshAll}
        isRefreshing={summary.isValidating || analytics.isValidating}
        lastUpdatedIso={data.generatedAt}
      />

      <ExecutiveSummaryCard summary={data} analytics={analytics.data} range={range} />

      <KpiCardsGrid kpis={data.kpis} />

      <AnalyticsChartsGrid
        analytics={analytics.data}
        isLoading={analytics.isLoading}
        error={analytics.error}
        onRetry={() => void analytics.mutate()}
      />

      <OverviewInsightsCharts
        sectionPublishCounts={data.kpis.sectionPublishCounts}
        queryCounts={data.queryCounts}
        aiUsageToday={data.aiUsageToday}
      />

      {/* Operational Widgets Row 1: Unread Queries + Upcoming LinkedIn Posts */}
      <section aria-label="Inbox and publishing queue" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <UnreadQueriesWidget
            queries={data.unreadQueries}
            onReplied={() => {
              void summary.mutate();
              void globalMutate(API_ROUTES.ADMIN_NOTIFICATIONS);
            }}
          />
        </div>
        <div className="lg:col-span-5">
          <LinkedInCalendarWidget posts={data.upcomingLinkedInPosts} />
        </div>
      </section>

      {/* Operational Widgets Row 2: Connections, Cron Status & AI Health */}
      <section
        aria-label="Connections, cron automation, and AI health"
        className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
      >
        <ConnectionHealthWidget />
        <CronStatusWidget cron={data.cronStatus} />
        <div className="md:col-span-2 xl:col-span-1">
          <AiUsageHealthWidget providers={data.aiUsageToday} />
        </div>
      </section>

      {/* Operational Widgets Row 3: Content Completeness & Daily Learning */}
      <section
        aria-label="Content health and daily learning"
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        <div className="lg:col-span-7">
          <ContentChecklistWidget items={data.contentChecklist} />
        </div>
        <div className="lg:col-span-5">
          <LearningTodayWidget learning={data.learningToday} />
        </div>
      </section>
    </div>
  );
}
