'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertCircle, AlertTriangle, ArrowRight } from 'lucide-react';
import { CONNECTION_ALERT_STATUSES } from '@/constants/connections';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { cn } from '@/lib/utils';
import type { ConnectionsOverviewData } from '@/types/connections';

/**
 * Top AdminShell warning banner rendered on Dashboard, Connections, Mailboxes, and LinkedIn routes
 * whenever any connected account is expiring soon, revoked, failing refresh, or needs reconnect.
 */
export function ConnectionHealthBanner() {
  const pathname = usePathname() || '';
  const shouldFetchConnections =
    pathname === ADMIN_ROUTES.DASHBOARD ||
    pathname.startsWith(ADMIN_ROUTES.CONNECTIONS) ||
    pathname.startsWith(ADMIN_ROUTES.MAILBOXES) ||
    pathname.startsWith(ADMIN_ROUTES.LINKEDIN);

  const { data } = useApi<ConnectionsOverviewData>(
    shouldFetchConnections ? API_ROUTES.ADMIN_CONNECTIONS : null,
    {
      refreshInterval: 60_000,
      revalidateOnFocus: false,
    },
  );

  if (!data || data.summary.attentionCount === 0) {
    return null;
  }

  const flagged = data.accounts.filter((a) => CONNECTION_ALERT_STATUSES.includes(a.status));
  const hasCritical = flagged.some((a) => a.status !== 'expiring');
  const firstTarget = flagged[0];
  const href = firstTarget
    ? `${ADMIN_ROUTES.CONNECTIONS}?reconnect=${encodeURIComponent(firstTarget.id)}`
    : ADMIN_ROUTES.CONNECTIONS;

  const summaryLabels = flagged
    .slice(0, 3)
    .map((acc) => {
      const label = acc.email || acc.name || acc.provider;
      if (acc.status === 'expiring' && acc.daysUntilExpiry !== null) {
        return `${label} (expires in ${acc.daysUntilExpiry}d)`;
      }
      return `${label} (${acc.status.replace('_', ' ')})`;
    })
    .join(', ');

  return (
    <div
      role="alert"
      className={cn(
        'border-b px-3 py-2.5 text-xs sm:px-6',
        hasCritical
          ? 'border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] text-[var(--status-danger)]'
          : 'border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
      )}
    >
      <div className="mx-auto flex max-w-[1600px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 sm:items-center">
          {hasCritical ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" aria-hidden="true" />
          )}
          <p className="leading-snug">
            <strong className="font-semibold">
              {flagged.length} connected account{flagged.length === 1 ? '' : 's'} require attention:
            </strong>{' '}
            <span>{summaryLabels}</span>
            {flagged.length > 3 && <span> +{flagged.length - 3} more</span>}
          </p>
        </div>

        <Link
          href={href}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start rounded-[var(--radius-sm)] border border-current/30 px-3 py-1.5 font-semibold transition-opacity hover:opacity-85 sm:self-auto"
        >
          <span>Manage connections</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
