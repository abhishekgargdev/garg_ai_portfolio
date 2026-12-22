'use client';

import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Link2,
  Mail,
  Share2,
} from 'lucide-react';
import { Badge, Card, Skeleton } from '@/components/ui';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import type { ConnectionsOverviewData } from '@/types/connections';
import { formatRelativeExpiry } from './format-time';

/**
 * Responsive Admin Dashboard widget displaying live OAuth connection health across Google & LinkedIn.
 */
export function ConnectionHealthWidget() {
  const { data, isLoading, error } = useApi<ConnectionsOverviewData>(
    API_ROUTES.ADMIN_CONNECTIONS,
    { refreshInterval: 60_000 },
  );

  if (isLoading && !data) {
    return (
      <Card variant="solid" padding="md" className="h-full space-y-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  const summary = data?.summary ?? {
    total: 0,
    active: 0,
    expiring: 0,
    needsReconnect: 0,
    revoked: 0,
    error: 0,
    attentionCount: 0,
  };

  return (
    <article className="surface-glass flex h-full flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <Link2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                Connection Health
              </h2>
              <p className="truncate text-xs text-[var(--text-muted)]">
                Gmail &amp; LinkedIn OAuth tokens
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {summary.attentionCount > 0 ? (
              <Badge
                variant={
                  summary.needsReconnect + summary.error + summary.revoked > 0
                    ? 'danger'
                    : 'warning'
                }
              >
                {summary.attentionCount} attention
              </Badge>
            ) : summary.total > 0 ? (
              <Badge variant="success">All healthy</Badge>
            ) : (
              <Badge variant="neutral">None</Badge>
            )}
          </div>
        </div>

        {error ? (
          <p className="text-xs text-[var(--status-danger)]">
            Unable to load connection status.
          </p>
        ) : data && data.accounts.length > 0 ? (
          <ul className="space-y-2">
            {data.accounts.slice(0, 4).map((acc) => {
              const Icon = acc.provider === 'google' ? Mail : Share2;
              const isOk = acc.status === 'active';
              const isWarn = acc.status === 'expiring';
              const expiresMs = acc.accessTokenExpiresAt
                ? Date.parse(acc.accessTokenExpiresAt)
                : Number.NaN;
              const expiryLabel =
                isOk && !Number.isNaN(expiresMs) && expiresMs <= Date.now()
                  ? 'Auto-refresh'
                  : formatRelativeExpiry(acc.accessTokenExpiresAt);

              return (
                <li
                  key={acc.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-solid)]" aria-hidden="true" />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {acc.email || acc.name || acc.provider}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="whitespace-nowrap text-[11px] text-[var(--text-muted)] tabular-nums">
                      {expiryLabel}
                    </span>
                    {isOk ? (
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-[var(--status-success)]"
                        aria-label="Active"
                      />
                    ) : isWarn ? (
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-[var(--status-warning)]"
                        aria-label="Expiring soon"
                      />
                    ) : (
                      <AlertCircle
                        className="h-3.5 w-3.5 text-[var(--status-danger)]"
                        aria-label="Needs reconnect"
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
            No OAuth accounts connected yet. Connect Gmail or LinkedIn to monitor token lifecycle.
          </p>
        )}
      </div>

      <Link
        href={ADMIN_ROUTES.CONNECTIONS}
        className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs font-medium text-[var(--accent-solid)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)]"
      >
        <span>Open Token Manager ({summary.active}/{summary.total} active)</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </article>
  );
}
