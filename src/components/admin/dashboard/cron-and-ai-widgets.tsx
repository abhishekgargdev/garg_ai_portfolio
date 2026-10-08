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

  return (
    <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <ServerCog className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Cron Job Status
              </h2>
              <p className="text-xs text-[var(--text-muted)]">{cron.jobName}</p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 text-xs font-medium ${
              isIdle
                ? 'text-[var(--text-muted)]'
                : isHealthy
                  ? 'text-[var(--status-success)]'
                  : 'text-[var(--status-danger)]'
            }`}
          >
            {isIdle ? (
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : isHealthy ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isIdle ? 'Idle' : isHealthy ? 'Healthy' : `${cron.errorCount} errors`}
          </span>
        </div>

        {/* Summary metrics row */}
        <div className="grid grid-cols-3 gap-3 border-y border-[var(--border-subtle)] py-3 text-xs">
          <div>
            <p className="text-[var(--text-muted)]">Last run</p>
            <p className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
              {formatRunTime(cron.lastRunAt)}
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">Deleted</p>
            <p className="mt-0.5 font-semibold text-[var(--text-primary)] tabular-nums">
              {cron.totalDeleted.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">Errors</p>
            <p
              className={`mt-0.5 font-semibold tabular-nums ${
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
            description="Automated mailbox cleanup results appear after the first scheduled execution."
            className="py-6"
          />
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border-subtle)]">
            {cron.mailboxes.map((mb) => (
              <li
                key={mb.mailbox}
                className="flex items-center justify-between gap-3 py-2.5 text-xs first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text-primary)]">{mb.mailbox}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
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
      </div>

      {cron.lastError && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--radius-sm)] border border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]"
        >
          {cron.lastError}
        </p>
      )}
    </article>
  );
}

/**
 * Displays today's AI usage per provider along with live Redis key pool health (healthy / cooling down).
 */
export function AiUsageHealthWidget({ providers }: AiUsageHealthWidgetProps) {
  const totalRequests = providers.reduce((sum, p) => sum + p.requestsToday, 0);

  return (
    <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Usage Today &amp; Key Health
              </h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {totalRequests.toLocaleString()} requests across {providers.length} providers
              </p>
            </div>
          </div>
          <Link
            href={ADMIN_ROUTES.AI_USAGE}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap shrink-0"
          >
            <span>Routing</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <ul className="divide-y divide-[var(--border-subtle)]">
          {providers.map((item) => {
            const meta = HEALTH_META[item.health];
            const HealthIcon = meta.Icon;

            return (
              <li key={item.provider} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {item.requestsToday} req · {item.tokensToday.toLocaleString()} tokens
                      {item.avgLatencyMs > 0 ? ` · ${item.avgLatencyMs}ms avg` : ''}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${meta.colorClass}`}
                    >
                      <HealthIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {meta.label}
                    </span>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {item.totalKeys > 0
                        ? `${item.healthyKeys}/${item.totalKeys} keys active`
                        : `${item.successRatePct}% ok`}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}
