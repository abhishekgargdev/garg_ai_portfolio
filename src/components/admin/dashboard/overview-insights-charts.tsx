'use client';

import Link from 'next/link';
import { Bot, Inbox, Layers } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ADMIN_ROUTES } from '@/constants/routes';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import type { AiProviderHealthSummary, SectionPublishCount } from '@/types/dashboard';
import type { QueryFolderCounts } from '@/types/queries';

export interface OverviewInsightsChartsProps {
  sectionPublishCounts: SectionPublishCount[];
  queryCounts: QueryFolderCounts;
  aiUsageToday: AiProviderHealthSummary[];
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  borderRadius: '10px',
  fontSize: '12px',
  color: 'var(--text-primary)',
};

const QUERY_COLORS: Record<string, string> = {
  New: '#14B8A6',
  Open: '#0EA5E9',
  Replied: '#22C55E',
  Archived: '#64748B',
  Spam: '#F43F5E',
};

/**
 * Operational & portfolio distribution graphs for the /admin Overview dashboard:
 * - Published vs Draft portfolio items across all sections (Grouped BarChart)
 * - Contact query pipeline status breakdown (Donut PieChart)
 * - AI provider requests & average latency comparison (BarChart)
 */
export function OverviewInsightsCharts({
  sectionPublishCounts,
  queryCounts,
  aiUsageToday,
}: OverviewInsightsChartsProps) {
  const reducedMotion = usePrefersReducedMotion();

  const sectionData = sectionPublishCounts.map((sec) => ({
    name: sec.label.replace(' & ', '/'),
    published: sec.published,
    draft: sec.draft,
  }));

  const querySlices = [
    { name: 'New', value: queryCounts.new, color: QUERY_COLORS.New },
    { name: 'Open', value: queryCounts.open, color: QUERY_COLORS.Open },
    { name: 'Replied', value: queryCounts.replied, color: QUERY_COLORS.Replied },
    { name: 'Archived', value: queryCounts.archived, color: QUERY_COLORS.Archived },
    { name: 'Spam', value: queryCounts.spam, color: QUERY_COLORS.Spam },
  ].filter((slice) => slice.value > 0);

  const hasQuerySlices = querySlices.length > 0;
  const chartQueryData = hasQuerySlices
    ? querySlices
    : [{ name: 'No Queries', value: 1, color: '#334155' }];

  const aiChartData = aiUsageToday.map((provider) => ({
    name: provider.label.replace('Google ', '').replace('xAI ', ''),
    requests: provider.requestsToday,
    latency: provider.avgLatencyMs,
    successRate: provider.successRatePct,
  }));

  return (
    <section
      aria-label="Portfolio, inbox, and AI telemetry charts"
      className="grid grid-cols-1 gap-5 lg:grid-cols-12"
    >
      {/* 1. Published vs Draft Content by Section (BarChart) */}
      <article className="surface-glass rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Portfolio Inventory Graph
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Published vs draft entries per section
              </p>
            </div>
          </div>
          <Link
            href={ADMIN_ROUTES.PROJECTS}
            className="text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap"
          >
            Manage →
          </Link>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sectionData}
              margin={{ top: 6, right: 8, left: -20, bottom: 24 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--border-subtle)"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                interval={0}
                angle={-25}
                textAnchor="end"
                height={52}
                tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend
                verticalAlign="top"
                height={24}
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', color: 'var(--text-muted)' }}
              />
              <Bar
                dataKey="published"
                name="Published"
                stackId="items"
                fill="#14B8A6"
                radius={[0, 0, 0, 0]}
                isAnimationActive={!reducedMotion}
              />
              <Bar
                dataKey="draft"
                name="Draft"
                stackId="items"
                fill="#F59E0B"
                radius={[4, 4, 0, 0]}
                isAnimationActive={!reducedMotion}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>

      {/* 2. Query Pipeline Breakdown Donut */}
      <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Query Pipeline
              </h2>
              <p className="text-xs text-[var(--text-muted)]">Inbox status mix</p>
            </div>
          </div>
          <Link
            href={ADMIN_ROUTES.INBOX}
            className="text-xs font-medium text-[var(--accent-solid)] hover:underline"
          >
            Inbox →
          </Link>
        </div>

        <div className="relative h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartQueryData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={70}
                paddingAngle={hasQuerySlices ? 3 : 0}
                isAnimationActive={!reducedMotion}
              >
                {chartQueryData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} stroke="transparent" />
                ))}
              </Pie>
              {hasQuerySlices && <Tooltip contentStyle={TOOLTIP_STYLE} />}
            </PieChart>
          </ResponsiveContainer>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold text-[var(--text-primary)] tabular-nums">
              {queryCounts.all}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">queries</span>
          </div>
        </div>

        <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
          {[
            { label: 'New', val: queryCounts.new, color: QUERY_COLORS.New },
            { label: 'Open', val: queryCounts.open, color: QUERY_COLORS.Open },
            { label: 'Replied', val: queryCounts.replied, color: QUERY_COLORS.Replied },
            { label: 'Spam', val: queryCounts.spam, color: QUERY_COLORS.Spam },
          ].map((row) => (
            <li key={row.label} className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: row.color }}
                  aria-hidden="true"
                />
                {row.label}
              </span>
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {row.val}
              </span>
            </li>
          ))}
        </ul>
      </article>

      {/* 3. AI Provider Requests & Latency Chart */}
      <article className="surface-glass rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Routing & Latency
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Requests today vs avg response latency (ms)
              </p>
            </div>
          </div>
          <Link
            href={ADMIN_ROUTES.AI_USAGE}
            className="text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap"
          >
            AI Hub →
          </Link>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={aiChartData}
              margin={{ top: 6, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--border-subtle)"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend
                verticalAlign="top"
                height={24}
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '11px', color: 'var(--text-muted)' }}
              />
              <Bar
                yAxisId="left"
                dataKey="requests"
                name="Requests"
                fill="#0EA5E9"
                radius={[6, 6, 0, 0]}
                barSize={22}
                isAnimationActive={!reducedMotion}
              />
              <Bar
                yAxisId="right"
                dataKey="latency"
                name="Avg Latency (ms)"
                fill="#A855F7"
                radius={[6, 6, 0, 0]}
                barSize={22}
                isAnimationActive={!reducedMotion}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-center text-[11px]">
          {aiUsageToday.map((p) => (
            <div key={p.provider} className="rounded bg-[var(--bg-elevated)] px-2 py-1">
              <p className="truncate font-medium text-[var(--text-secondary)]">
                {p.label.replace('Google ', '').replace('xAI ', '')}
              </p>
              <p className="font-semibold text-[var(--text-primary)] tabular-nums">
                {p.successRatePct}% ok
              </p>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}
