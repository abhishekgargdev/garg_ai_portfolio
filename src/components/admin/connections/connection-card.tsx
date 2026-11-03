'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Link2,
  Link2Off,
  Mail,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, Switch } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { ConnectedAccountDto } from '@/types/connections';
import { formatRelativeExpiry, formatRelativePast } from './format-time';

export interface ConnectionCardProps {
  account: ConnectedAccountDto;
  highlighted?: boolean;
  onRefresh: (account: ConnectedAccountDto) => Promise<void>;
  onTest: (account: ConnectedAccountDto) => Promise<void>;
  onReconnect: (account: ConnectedAccountDto) => Promise<void>;
  onDisconnect: (account: ConnectedAccountDto) => Promise<void>;
  onToggleAlert: (account: ConnectedAccountDto, next: boolean) => Promise<void>;
}

function getStatusBadge(account: ConnectedAccountDto): {
  variant: 'success' | 'warning' | 'danger';
  label: string;
  icon: typeof CheckCircle2;
} {
  if (account.status === 'active') {
    return { variant: 'success', label: 'Active', icon: CheckCircle2 };
  }
  if (account.status === 'expiring') {
    const days = account.daysUntilExpiry;
    const label =
      days !== null && days > 0
        ? `Expiring in ${days} day${days === 1 ? '' : 's'}`
        : 'Expiring soon';
    return { variant: 'warning', label, icon: AlertTriangle };
  }
  if (account.status === 'needs_reconnect') {
    return { variant: 'danger', label: 'Needs reconnect', icon: AlertCircle };
  }
  if (account.status === 'revoked') {
    return { variant: 'danger', label: 'Revoked', icon: Link2Off };
  }
  return { variant: 'danger', label: 'Refresh error', icon: AlertCircle };
}

export function ConnectionCard({
  account,
  highlighted = false,
  onRefresh,
  onTest,
  onReconnect,
  onDisconnect,
  onToggleAlert,
}: ConnectionCardProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [togglingAlert, setTogglingAlert] = useState(false);

  const statusMeta = getStatusBadge(account);
  const StatusIcon = statusMeta.icon;
  const isGoogle = account.provider === 'google';
  const ProviderIcon = isGoogle ? Mail : Share2;
  const providerTitle = isGoogle ? 'Google (Gmail)' : 'LinkedIn';
  const busy = refreshing || testing || reconnecting || disconnecting;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh(account);
    } finally {
      setRefreshing(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await onTest(account);
    } finally {
      setTesting(false);
    }
  };

  const handleReconnect = async () => {
    setReconnecting(true);
    try {
      await onReconnect(account);
    } finally {
      setReconnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await onDisconnect(account);
      setDisconnectOpen(false);
    } finally {
      setDisconnecting(false);
    }
  };

  const handleToggleAlert = async (next: boolean) => {
    setTogglingAlert(true);
    try {
      await onToggleAlert(account, next);
    } finally {
      setTogglingAlert(false);
    }
  };

  return (
    <Card
      variant="glass"
      padding="md"
      className={cn(
        'flex flex-col justify-between gap-4 border border-[var(--border-subtle)]',
        highlighted && 'ring-2 ring-[var(--accent-solid)] border-[var(--border-accent)]',
      )}
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {account.avatar ? (
              <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                <Image
                  src={account.avatar}
                  alt={account.name || providerTitle}
                  fill
                  sizes="44px"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
                <ProviderIcon className="h-5 w-5" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-semibold text-[var(--text-primary)]">
                  {account.name || account.email || providerTitle}
                </h3>
                <Badge variant="neutral">{providerTitle}</Badge>
              </div>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {account.email || account.externalId}
              </p>
            </div>
          </div>

          <Badge variant={statusMeta.variant} className="self-start">
            <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{statusMeta.label}</span>
          </Badge>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-[var(--text-muted)]">Access token expiry</dt>
            <dd className="mt-1 font-medium text-[var(--text-primary)]">
              {formatRelativeExpiry(account.accessTokenExpiresAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Last refresh</dt>
            <dd className="mt-1 font-medium text-[var(--text-primary)]">
              {formatRelativePast(account.lastRefreshAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Last health check</dt>
            <dd className="mt-1 font-medium text-[var(--text-primary)]">
              {formatRelativePast(account.lastHealthCheckAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Refresh mode</dt>
            <dd className="mt-1 inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
              <KeyRound className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
              <span>
                {account.hasRefreshToken ? `Auto (v${account.tokenVersion})` : 'Manual 60d'}
              </span>
            </dd>
          </div>
        </dl>

        {account.scopes.length > 0 && (
          <p className="text-xs text-[var(--text-muted)] break-words">
            <span className="font-medium text-[var(--text-secondary)]">Scopes: </span>
            {account.scopes.join(', ')}
          </p>
        )}

        {account.lastError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] px-3 py-2.5 text-xs text-[var(--status-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 break-words">
              <span className="font-semibold">Last error: </span>
              <span>{account.lastError}</span>
              {account.refreshFailureCount > 0 && (
                <span className="ml-1.5 opacity-80">
                  ({account.refreshFailureCount} failure{account.refreshFailureCount === 1 ? '' : 's'})
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Switch
            id={`alert-email-${account.id}`}
            checked={account.alertByEmail}
            disabled={togglingAlert}
            onChange={(checked) => void handleToggleAlert(checked)}
            label="Alert me by email"
            description="Notify on expiry warnings or invalid_grant"
          />
          {account.lastReminderLevelSent !== null && (
            <span className="text-xs text-[var(--text-muted)]">
              Last reminder: {account.lastReminderLevelSent === 0 ? 'expiry day' : `${account.lastReminderLevelSent}d`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="min-h-11"
            isLoading={refreshing}
            disabled={busy || (!isGoogle && !account.hasRefreshToken)}
            onClick={() => void handleRefresh()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            title={
              !isGoogle && !account.hasRefreshToken
                ? 'Standard LinkedIn apps do not issue refresh tokens — use Reconnect instead'
                : 'Force refresh access token now'
            }
          >
            Refresh now
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="min-h-11"
            isLoading={testing}
            disabled={busy}
            onClick={() => void handleTest()}
            leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
          >
            Test connection
          </Button>
          <Button
            variant={account.status === 'active' ? 'ghost' : 'primary'}
            size="sm"
            className="min-h-11"
            isLoading={reconnecting}
            disabled={busy}
            onClick={() => void handleReconnect()}
            leftIcon={<Link2 className="h-3.5 w-3.5" />}
          >
            Reconnect
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)]"
            disabled={busy}
            onClick={() => setDisconnectOpen(true)}
            leftIcon={<Link2Off className="h-3.5 w-3.5" />}
          >
            Disconnect
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        onConfirm={() => void handleDisconnect()}
        isLoading={disconnecting}
        title={`Disconnect ${providerTitle}?`}
        description={`This revokes the OAuth token at ${providerTitle} and permanently deletes the encrypted token for ${account.email || account.name}. Automated jobs using this account will pause until reconnected.`}
        confirmLabel="Revoke & Disconnect"
        variant="danger"
      />
    </Card>
  );
}
