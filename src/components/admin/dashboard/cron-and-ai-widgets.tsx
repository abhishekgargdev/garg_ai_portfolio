'use client';

import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  ServerCog,
  Snowflake,
} from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { EmptyState } from '@/components/ui';
import type {
  AiKeyHealthState,
  AiProviderHealthSummary,
  CronStatusSummary,
} from '@/types/dashboard';

export interface CronStatusWidgetProps {
  cron: CronStatusSummary;
}

export interface AiUsageHealthWidgetProps {
  providers: AiProviderHealthSummary[];
}

function formatRunTime(iso: string | null): string {
  if (!iso) return 'Never run';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const HEALTH_META: Record<
  AiKeyHealthState,
  { label: string; colorClass: string; Icon: typeof CheckCircle2 }
> = {
  healthy: {
    label: 'Healthy',
    colorClass: 'text-[var(--status-success)]',
    Icon: CheckCircle2,
  },
  cooling_down: {
    label: 'Cooling down',
    colorClass: 'text-[var(--status-warning)]',
    Icon: Snowflake,
  },
  degraded: {
    label: 'Degraded',
    colorClass: 'text-[var(--status-danger)]',
    Icon: AlertCircle,
  },
  unconfigured: {
    label: 'Unconfigured',
    colorClass: 'text-[var(--text-muted)]',
    Icon: AlertTriangle,
  },
};

/**
 * Displays latest mailbox cleanup cron run timestamp, per-mailbox deleted count, and errors.
 */
export function CronStatusWidget({ cron }: CronStatusWidgetProps) {
  const isHealthy = cron.status === 'success' && cron.errorCount === 0;
  const isIdle = cron.status === 'idle';
  const errorLabel = cron.errorCount === 1 ? '1 error' : `${cron.errorCount} errors`;

  return (
    <article className="surface-glass flex h-full flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <ServerCog className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                Cron Job Status
              </h2>
              <p className="truncate text-xs text-[var(--text-muted)]">{cron.jobName}</p>
            </div>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
              isIdle
                ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                : isHealthy
                  ? 'border-[var(--status-success)]/30 bg-[var(--status-success)]/10 text-[var(--status-success)]'
                  : 'border-[var(--status-danger)]/30 bg-[var(--status-danger)]/10 text-[var(--status-danger)]'
            }`}
          >
            {isIdle ? (
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : isHealthy ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isIdle ? 'Idle' : isHealthy ? 'Healthy' : errorLabel}</span>
          </span>
        </div>

        {/* Summary metrics row */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
            <p className="text-[11px] text-[var(--text-muted)]">Last run</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {formatRunTime(cron.lastRunAt)}
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
            <p className="text-[11px] text-[var(--text-muted)]">Deleted</p>
            <p className="mt-0.5 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {cron.totalDeleted.toLocaleString()}
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
            <p className="text-[11px] text-[var(--text-muted)]">Errors</p>
            <p
              className={`mt-0.5 text-xs font-semibold tabular-nums ${
                cron.errorCount > 0 ? 'text-[var(--status-danger)]' : 'text-[var(--status-success)]'
              }`}
            >
              {cron.errorCount}
            </p>
          </div>
        </div>

        {/* Per-mailbox cleanup breakdown */}
        {cron.mailboxes.length === 0 ? (
          <EmptyState
            title="No mailbox runs recorded"
            description="Scheduled mailbox cleanup summaries will appear here after the next run."
            className="py-4"
          />
        ) : (
          <ul className="space-y-2">
            {cron.mailboxes.map((mb) => (
              <li
                key={mb.mailbox}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text-primary)]">{mb.mailbox}</p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {mb.provider}
                    {mb.error ? ` · ${mb.error}` : ''}
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-[var(--text-primary)] tabular-nums">
                  {mb.deletedCount} deleted
                </span>
              </li>
            ))}
          </ul>
        )}

        {cron.lastError && (
          <p
            role="alert"
            className="rounded-[var(--radius-sm)] border border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]"
          >
            {cron.lastError}
          </p>
        )}
      </div>

      <Link
        href={ADMIN_ROUTES.MAILBOXES}
        className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs font-medium text-[var(--accent-solid)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)]"
      >
        <span>Manage Mailboxes &amp; Cleanup Rules</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </article>
  );
}

/**
 * Displays today's AI usage per provider along with live Redis key pool health (healthy / cooling down).
 */
export function AiUsageHealthWidget({ providers }: AiUsageHealthWidgetProps) {
  const totalRequests = providers.reduce((sum, p) => sum + p.requestsToday, 0);

  return (
    <article className="surface-glass flex h-full flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <Bot className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                AI Usage Today &amp; Key Health
              </h2>
              <p className="truncate text-xs text-[var(--text-muted)] tabular-nums">
                {totalRequests.toLocaleString()} requests across {providers.length} providers
              </p>
            </div>
          </div>

          <Link
            href={ADMIN_ROUTES.AI_USAGE}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap"
          >
            <span>Routing</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <ul className="space-y-2">
          {providers.map((item) => {
            const meta = HEALTH_META[item.health];
            const HealthIcon = meta.Icon;

            return (
              <li
                key={item.provider}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)] tabular-nums">
                    {item.requestsToday} req · {item.tokensToday.toLocaleString()} tokens
                    {item.avgLatencyMs > 0 ? ` · ${item.avgLatencyMs}ms avg` : ''}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${meta.colorClass}`}
                  >
                    <HealthIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {meta.label}
                  </span>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                    {item.totalKeys > 0
                      ? `${item.healthyKeys}/${item.totalKeys} keys active`
                      : `${item.successRatePct}% ok`}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <Link
        href={ADMIN_ROUTES.AI_USAGE}
        className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs font-medium text-[var(--accent-solid)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)]"
      >
        <span>Open AI Routing &amp; Key Pool</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </article>
  );
}
