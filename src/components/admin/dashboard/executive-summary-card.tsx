'use client';

import Link from 'next/link';
import {
  Activity,
  Archive,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Flame,
  Inbox,
  MailCheck,
  MailOpen,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { Badge } from '@/components/ui';
import type { AnalyticsRange } from '@/constants/dashboard';
import type { DashboardAnalyticsData, DashboardSummaryData } from '@/types/dashboard';

export interface ExecutiveSummaryCardProps {
  summary: DashboardSummaryData;
  analytics?: DashboardAnalyticsData;
  range: AnalyticsRange;
}

/**
 * Executive portfolio summary & live operational pulse banner shown near the top
 * of the /admin overview dashboard.
 */
export function ExecutiveSummaryCard({
  summary,
  analytics,
  range,
}: ExecutiveSummaryCardProps) {
  const { kpis, queryCounts, aiUsageToday, contentChecklist, upcomingLinkedInPosts, learningToday } =
    summary;

  const totalPublished = kpis.sectionPublishCounts.reduce((sum, s) => sum + s.published, 0);
  const totalDrafts = kpis.sectionPublishCounts.reduce((sum, s) => sum + s.draft, 0);
  const totalContent = totalPublished + totalDrafts;
  const publishRatioPct = totalContent > 0 ? Math.round((totalPublished / totalContent) * 100) : 100;

  const passedChecks = contentChecklist.filter((c) => c.completed).length;
  const readinessPct =
    contentChecklist.length > 0
      ? Math.round((passedChecks / contentChecklist.length) * 100)
      : 100;

  const totalConversions = kpis.resumeDownloads + kpis.newQueries;
  const conversionRatePct =
    kpis.uniqueVisitors > 0
      ? Number(((totalConversions / kpis.uniqueVisitors) * 100).toFixed(1))
      : 0;

  const activeTotalQueries = Math.max(0, queryCounts.all - queryCounts.spam);
  const resolvedRatePct =
    activeTotalQueries > 0
      ? Math.round((queryCounts.replied / activeTotalQueries) * 100)
      : 100;

  const totalAiRequestsToday = aiUsageToday.reduce((sum, p) => sum + p.requestsToday, 0);
  const healthyProviders = aiUsageToday.filter((p) => p.health === 'healthy').length;

  const viewsForRange = analytics ? analytics.totalVisits : kpis.pageViews30d;
  const visitorsForRange = analytics ? analytics.totalUniqueVisitors : kpis.uniqueVisitors;

  const queryBuckets = [
    {
      label: 'Unread',
      value: queryCounts.new,
      href: `${ADMIN_ROUTES.INBOX}?bucket=new`,
      icon: Inbox,
      tone:
        queryCounts.new > 0
          ? 'text-[var(--accent-solid)] border-[var(--border-accent)] bg-[var(--accent-soft)]'
          : 'text-[var(--text-secondary)] border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
    },
    {
      label: 'Open',
      value: queryCounts.open,
      href: `${ADMIN_ROUTES.INBOX}?bucket=open`,
      icon: MailOpen,
      tone: 'text-[var(--text-secondary)] border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
    },
    {
      label: 'Replied',
      value: queryCounts.replied,
      href: `${ADMIN_ROUTES.INBOX}?bucket=replied`,
      icon: MailCheck,
      tone: 'text-[var(--status-success)] border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
    },
    {
      label: 'Starred',
      value: queryCounts.starred,
      href: `${ADMIN_ROUTES.INBOX}?bucket=starred`,
      icon: Star,
      tone: 'text-[var(--status-warning)] border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
    },
    {
      label: 'Spam Filtered',
      value: queryCounts.spam,
      href: `${ADMIN_ROUTES.INBOX}?bucket=spam`,
      icon: ShieldAlert,
      tone: 'text-[var(--text-muted)] border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
    },
    {
      label: 'Total Archived',
      value: queryCounts.archived,
      href: `${ADMIN_ROUTES.INBOX}?bucket=archived`,
      icon: Archive,
      tone: 'text-[var(--text-muted)] border-[var(--border-subtle)] bg-[var(--bg-elevated)]',
    },
  ];

  return (
    <section
      aria-label="Executive portfolio summary"
      className="surface-glass relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[var(--accent-soft)] opacity-50 blur-3xl"
      />

      <div className="relative space-y-5">
        {/* Header + Live Narrative Summary */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-solid)]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Executive Summary
              </span>
              <Badge variant={summary.source === 'database' ? 'success' : 'neutral'}>
                {summary.source === 'database' ? 'Live Database' : 'Preview Telemetry'}
              </Badge>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                <Flame className="h-3.5 w-3.5 text-[var(--status-warning)]" aria-hidden="true" />
                {learningToday.streakDays}d learning streak
              </span>
            </div>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Over the <span className="font-semibold text-[var(--text-primary)]">{range.toUpperCase()}</span>{' '}
              window your portfolio logged{' '}
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {viewsForRange.toLocaleString()}
              </span>{' '}
              page views across{' '}
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {visitorsForRange.toLocaleString()}
              </span>{' '}
              unique visitors ({kpis.pageViewsDeltaPct >= 0 ? '+' : ''}
              {kpis.pageViewsDeltaPct}% week-over-week). You currently have{' '}
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {totalPublished}
              </span>{' '}
              published items ({publishRatioPct}% live),{' '}
              <span className="font-semibold text-[var(--accent-solid)] tabular-nums">
                {queryCounts.new}
              </span>{' '}
              unread {queryCounts.new === 1 ? 'query' : 'queries'} awaiting reply, and{' '}
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {upcomingLinkedInPosts.length}
              </span>{' '}
              upcoming LinkedIn {upcomingLinkedInPosts.length === 1 ? 'post' : 'posts'} queued.
            </p>
          </div>

          <Link
            href={ADMIN_ROUTES.ANALYTICS}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)]"
          >
            <span>Deep Analytics</span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
          </Link>
        </div>

        {/* 4 Highlight Pulse Tiles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-3">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Visitor Conversion</span>
              <Activity className="h-3.5 w-3.5 text-[#14B8A6]" aria-hidden="true" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {conversionRatePct}%
              </span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {totalConversions} resumes + inquiries
              </span>
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-3">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Content Readiness</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {readinessPct}%
              </span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {passedChecks}/{contentChecklist.length} audits passing
              </span>
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-3">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Inbox Resolution</span>
              <MailCheck className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {resolvedRatePct}%
              </span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {queryCounts.replied} of {activeTotalQueries} legitimate resolved
              </span>
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-3">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>AI Calls Today</span>
              <Cpu className="h-3.5 w-3.5 text-[#A855F7]" aria-hidden="true" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {totalAiRequestsToday.toLocaleString()}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {healthyProviders}/{aiUsageToday.length} providers healthy
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Query Status Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Inbox Summary:
            </span>
            {queryBuckets.map((bucket) => {
              const Icon = bucket.icon;
              return (
                <Link
                  key={bucket.label}
                  href={bucket.href}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:border-[var(--border-accent)] ${bucket.tone}`}
                >
                  <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{bucket.label}</span>
                  <span className="font-bold tabular-nums">{bucket.value}</span>
                </Link>
              );
            })}
          </div>

          <Link
            href={ADMIN_ROUTES.INBOX}
            className="text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap"
          >
            Manage all {queryCounts.all} queries →
          </Link>
        </div>
      </div>
    </section>
  );
}
