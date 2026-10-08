'use client';

import Link from 'next/link';
import { ExternalLink, Globe, Laptop, Smartphone, Tablet } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { ChartSkeleton, EmptyState, ErrorState } from '@/components/ui';
import type { DashboardAnalyticsData } from '@/types/dashboard';

export interface AnalyticsChartsGridProps {
  analytics?: DashboardAnalyticsData;
  isLoading: boolean;
  error?: Error | null;
  onRetry: () => void;
}

const DEVICE_COLORS: Record<'desktop' | 'mobile' | 'tablet', string> = {
  desktop: '#14B8A6',
  mobile: '#0EA5E9',
  tablet: '#6366F1',
};

const DEVICE_ICONS = {
  desktop: Laptop,
  mobile: Smartphone,
  tablet: Tablet,
} as const;

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  borderRadius: '10px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

/**
 * Recharts analytics visualization suite:
 * - Visits over time (AreaChart)
 * - Traffic by device (Donut PieChart)
 * - Top pages (BarChart)
 * - Top referrers (ranked list)
 * - Project views ranking (ranked list)
 */
export function AnalyticsChartsGrid({
  analytics,
  isLoading,
  error,
  onRetry,
}: AnalyticsChartsGridProps) {
  const reducedMotion = usePrefersReducedMotion();

  if (isLoading && !analytics) {
    return (
      <section aria-label="Traffic analytics" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ChartSkeleton />
        </div>
        <div className="lg:col-span-4">
          <ChartSkeleton />
        </div>
        <div className="lg:col-span-6">
          <ChartSkeleton />
        </div>
        <div className="lg:col-span-6">
          <ChartSkeleton />
        </div>
      </section>
    );
  }

  if (error && !analytics) {
    return (
      <ErrorState
        title="Unable to load traffic analytics"
        description={error.message}
        onRetry={onRetry}
      />
    );
  }

  if (!analytics) return null;

  return (
    <section aria-label="Traffic analytics" className="space-y-5">
      {/* Row 1: Visits Over Time (Area) + Traffic by Device (Donut) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <article className="surface-glass rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Visits Over Time
              </h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {analytics.totalVisits.toLocaleString()} total views ·{' '}
                {analytics.totalUniqueVisitors.toLocaleString()} unique visitors (
                {analytics.range.toUpperCase()})
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#14B8A6]" aria-hidden="true" />
                Views
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0EA5E9]" aria-hidden="true" />
                Unique
              </span>
            </div>
          </div>

          {analytics.visitsOverTime.length === 0 ? (
            <EmptyState
              title="No visit data yet"
              description="Page view analytics will populate automatically as visitors browse your portfolio."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.visitsOverTime}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ag-visits-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#14B8A6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="ag-unique-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={22}
                  />
                  <YAxis
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="views"
                    name="Page Views"
                    stroke="#14B8A6"
                    strokeWidth={2}
                    fill="url(#ag-visits-area)"
                    isAnimationActive={!reducedMotion}
                  />
                  <Area
                    type="monotone"
                    dataKey="uniqueVisitors"
                    name="Unique Visitors"
                    stroke="#0EA5E9"
                    strokeWidth={1.75}
                    fill="url(#ag-unique-area)"
                    isAnimationActive={!reducedMotion}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* Traffic by Device Donut */}
        <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-4">
          <div className="mb-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Traffic by Device
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Viewport breakdown ({analytics.range.toUpperCase()})
            </p>
          </div>

          <div className="relative h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.deviceBreakdown}
                  dataKey="count"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={76}
                  paddingAngle={3}
                  isAnimationActive={!reducedMotion}
                >
                  {analytics.deviceBreakdown.map((entry) => (
                    <Cell
                      key={entry.device}
                      fill={DEVICE_COLORS[entry.device]}
                      stroke="transparent"
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold text-[var(--text-primary)] tabular-nums">
                {analytics.totalVisits.toLocaleString()}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">visits</span>
            </div>
          </div>

          <ul className="mt-2 divide-y divide-[var(--border-subtle)] text-xs">
            {analytics.deviceBreakdown.map((entry) => {
              const Icon = DEVICE_ICONS[entry.device];
              return (
                <li key={entry.device} className="flex items-center justify-between py-2">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: DEVICE_COLORS[entry.device] }}
                      aria-hidden="true"
                    />
                    <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                    {entry.label}
                  </span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {entry.percentage}%{' '}
                    <span className="font-normal text-[var(--text-muted)]">
                      ({entry.count.toLocaleString()})
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </article>
      </div>

      {/* Row 2: Top Pages (Bar) + Top Referrers (List) + Project Views Ranking */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Top Pages Bar Chart */}
        <article className="surface-glass rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Top Pages</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Highest-traffic routes ({analytics.range.toUpperCase()})
            </p>
          </div>

          {analytics.topPages.length === 0 ? (
            <EmptyState
              title="No page metrics yet"
              description="Route metrics appear once public pages receive traffic."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.topPages}
                  layout="vertical"
                  margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={108}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar
                    dataKey="views"
                    name="Views"
                    fill="#14B8A6"
                    radius={[0, 6, 6, 0]}
                    barSize={16}
                    isAnimationActive={!reducedMotion}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* Top Referrers List */}
        <article className="surface-glass rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-3">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Top Referrers</h2>
            <p className="text-xs text-[var(--text-muted)]">Acquisition sources</p>
          </div>

          {analytics.topReferrers.length === 0 ? (
            <EmptyState
              title="No referrers recorded"
              description="External referring hosts will appear here."
            />
          ) : (
            <ul className="space-y-3.5">
              {analytics.topReferrers.map((ref) => (
                <li key={ref.host} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <Globe
                        className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{ref.host}</span>
                    </span>
                    <span className="shrink-0 text-[var(--text-muted)] tabular-nums">
                      {ref.visits.toLocaleString()} · {ref.sharePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full bg-accent-gradient"
                      style={{ width: `${Math.max(4, Math.min(100, ref.sharePct))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* Project Views Ranking */}
        <article className="surface-glass rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-4">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Project Views Ranking
            </h2>
            <p className="text-xs text-[var(--text-muted)]">Most viewed case studies</p>
          </div>

          {analytics.projectViewsRanking.length === 0 ? (
            <EmptyState
              title="No project views yet"
              description="Publish projects to track individual case study performance."
            />
          ) : (
            <ol className="divide-y divide-[var(--border-subtle)]">
              {analytics.projectViewsRanking.map((project, idx) => (
                <li key={project.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 shrink-0 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={PUBLIC_ROUTES.PROJECT_DETAIL(project.slug)}
                          className="inline-flex max-w-full items-center gap-1 truncate text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-solid)]"
                        >
                          <span className="truncate">{project.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                        </Link>
                        <p className="text-[11px] text-[var(--text-muted)] capitalize">
                          {project.type} project
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {project.views.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">{project.sharePct}%</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </article>
      </div>
    </section>
  );
}
