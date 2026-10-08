'use client';

import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Eye,
  FolderKanban,
  Inbox,
  Layers,
  Users,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { ADMIN_ROUTES } from '@/constants/routes';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { AnimatedCounter } from './animated-counter';
import type { DashboardKpis, SparklinePoint } from '@/types/dashboard';

export interface KpiCardsGridProps {
  kpis: DashboardKpis;
}

interface SparklineCardProps {
  id: string;
  label: string;
  value: number;
  subtitle: string;
  deltaPct?: number;
  data: SparklinePoint[];
  strokeColor: string;
  icon: typeof Eye;
  reducedMotion: boolean;
}

function KpiSparklineCard({
  id,
  label,
  value,
  subtitle,
  deltaPct,
  data,
  strokeColor,
  icon: Icon,
  reducedMotion,
}: SparklineCardProps) {
  const isPositive = (deltaPct ?? 0) >= 0;
  const gradientId = `kpi-spark-${id}`;

  return (
    <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 transition-colors hover:border-[var(--border-strong)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
          <p className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            <AnimatedCounter value={value} />
          </p>
        </div>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]"
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>

      <div className="mt-3 h-11 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity={0.32} />
                <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="value"
              stroke={strokeColor}
              strokeWidth={1.75}
              fill={`url(#${gradientId})`}
              isAnimationActive={!reducedMotion}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
        <span className="truncate text-[var(--text-muted)] tabular-nums">{subtitle}</span>
        {typeof deltaPct === 'number' && (
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 font-medium tabular-nums ${
              isPositive ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
            }`}
          >
            {isPositive ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isPositive ? '+' : ''}
            {deltaPct}%
          </span>
        )}
      </div>
    </article>
  );
}

/**
 * Responsive KPI overview:
 * - 1 col mobile, 2 cols tablet, 4 cols desktop for primary traffic & conversion metrics
 * - Secondary row pairing New Queries sparkline card with Published vs Draft per section breakdown.
 */
export function KpiCardsGrid({ kpis }: KpiCardsGridProps) {
  const reducedMotion = usePrefersReducedMotion();

  const totalPublished = kpis.sectionPublishCounts.reduce((sum, s) => sum + s.published, 0);
  const totalDrafts = kpis.sectionPublishCounts.reduce((sum, s) => sum + s.draft, 0);

  return (
    <section aria-label="Key performance indicators" className="space-y-5">
      {/* Primary 4-column responsive KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiSparklineCard
          id="page-views"
          label="Page Views (30d)"
          value={kpis.pageViews30d}
          subtitle={`7d: ${kpis.pageViews7d.toLocaleString()} views`}
          deltaPct={kpis.pageViewsDeltaPct}
          data={kpis.pageViewsSparkline}
          strokeColor="#14B8A6"
          icon={Eye}
          reducedMotion={reducedMotion}
        />

        <KpiSparklineCard
          id="unique-visitors"
          label="Unique Visitors (30d)"
          value={kpis.uniqueVisitors}
          subtitle="Privacy-first sessions"
          deltaPct={kpis.uniqueVisitorsDeltaPct}
          data={kpis.uniqueVisitorsSparkline}
          strokeColor="#0EA5E9"
          icon={Users}
          reducedMotion={reducedMotion}
        />

        <KpiSparklineCard
          id="project-views"
          label="Project Views (30d)"
          value={kpis.projectViews}
          subtitle="Case study detail visits"
          deltaPct={kpis.projectViewsDeltaPct}
          data={kpis.projectViewsSparkline}
          strokeColor="#2DD4BF"
          icon={FolderKanban}
          reducedMotion={reducedMotion}
        />

        <KpiSparklineCard
          id="resume-downloads"
          label="Resume Downloads (30d)"
          value={kpis.resumeDownloads}
          subtitle="Direct PDF exports"
          deltaPct={kpis.resumeDownloadsDeltaPct}
          data={kpis.resumeDownloadsSparkline}
          strokeColor="#38BDF8"
          icon={Download}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Secondary row: New Queries KPI + Published vs Draft per section */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <KpiSparklineCard
            id="new-queries"
            label="New Queries (30d)"
            value={kpis.newQueries}
            subtitle={`${kpis.unreadQueriesCount} awaiting reply`}
            data={kpis.newQueriesSparkline}
            strokeColor="#14B8A6"
            icon={Inbox}
            reducedMotion={reducedMotion}
          />
        </div>

        <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Published vs Draft by Section
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              <span className="font-medium text-[var(--status-success)]">
                {totalPublished} published
              </span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span className="font-medium text-[var(--status-warning)]">
                {totalDrafts} drafts
              </span>
            </p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
            {kpis.sectionPublishCounts.map((sec) => (
              <Link
                key={sec.section}
                href={sec.href || ADMIN_ROUTES.SECTION(sec.section)}
                className="group flex items-center justify-between gap-2 rounded-[var(--radius-sm)] py-1 text-xs transition-colors hover:text-[var(--accent-solid)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
              >
                <span className="truncate font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                  {sec.label}
                </span>
                <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {sec.published}
                  </span>
                  <span aria-hidden="true" className="mx-1">
                    /
                  </span>
                  <span
                    className={
                      sec.draft > 0 ? 'text-[var(--status-warning)]' : 'text-[var(--text-muted)]'
                    }
                  >
                    {sec.draft}d
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
