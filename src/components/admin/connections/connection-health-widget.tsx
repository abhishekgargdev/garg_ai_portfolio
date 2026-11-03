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
 * Compact Admin Dashboard widget displaying live OAuth connection health across Google & LinkedIn.
 */
export function ConnectionHealthWidget() {
  const { data, isLoading, error } = useApi<ConnectionsOverviewData>(
    API_ROUTES.ADMIN_CONNECTIONS,
    { refreshInterval: 60_000 },
  );

  if (isLoading && !data) {
    return (
      <Card variant="solid" padding="md" className="space-y-3">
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
    <Card variant="solid" padding="md" className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <Link2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Connection Health
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Gmail &amp; LinkedIn OAuth tokens
              </p>
            </div>
          </div>

          {summary.attentionCount > 0 ? (
            <Badge variant={summary.needsReconnect + summary.error + summary.revoked > 0 ? 'danger' : 'warning'}>
              {summary.attentionCount} attention
            </Badge>
          ) : summary.total > 0 ? (
            <Badge variant="success">All healthy</Badge>
          ) : (
            <Badge variant="neutral">None</Badge>
          )}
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
              return (
                <li
                  key={acc.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {acc.email || acc.name || acc.provider}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                      {formatRelativeExpiry(acc.accessTokenExpiresAt)}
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
          <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-subtle)] p-3 text-xs text-[var(--text-muted)]">
            No OAuth accounts connected yet. Connect Gmail or LinkedIn to monitor token lifecycle.
          </p>
        )}
      </div>

      <Link
        href={ADMIN_ROUTES.CONNECTIONS}
        className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--accent-solid)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)]"
      >
        <span>Open Token Manager ({summary.active}/{summary.total} active)</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}
