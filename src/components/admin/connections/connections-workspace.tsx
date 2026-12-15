'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Link2,
  Mail,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  useToast,
} from '@/components/ui';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import type {
  ConnectedAccountDto,
  ConnectionsOverviewData,
} from '@/types/connections';
import { ConnectionCard } from './connection-card';
import { ConnectionsSkeleton } from './connections-skeleton';
import { CronHistoryTable } from './cron-history-table';

export function ConnectionsWorkspace() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const reconnectTargetId = searchParams.get('reconnect');

  const { data, error, isLoading, isValidating, mutate } = useApi<ConnectionsOverviewData>(
    API_ROUTES.ADMIN_CONNECTIONS,
  );

  const [connectingProvider, setConnectingProvider] = useState<'google' | 'linkedin' | null>(null);
  const [permanentDeleteOptIn, setPermanentDeleteOptIn] = useState(false);
  const [runningDaily, setRunningDaily] = useState(false);

  const refreshOverview = useCallback(() => {
    void mutate();
  }, [mutate]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as {
        type?: string;
        message?: string;
        email?: string;
        memberName?: string;
      } | null;
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'GOOGLE_OAUTH_SUCCESS') {
        setConnectingProvider(null);
        toast.success(msg.email ? `Connected Google account ${msg.email}` : 'Google connected');
        refreshOverview();
      } else if (msg.type === 'GOOGLE_OAUTH_ERROR') {
        setConnectingProvider(null);
        toast.error(msg.message || 'Google authorization failed');
      } else if (msg.type === 'LINKEDIN_OAUTH_SUCCESS') {
        setConnectingProvider(null);
        toast.success(
          msg.memberName ? `Connected LinkedIn as ${msg.memberName}` : 'LinkedIn connected',
        );
        refreshOverview();
      } else if (msg.type === 'LINKEDIN_OAUTH_ERROR') {
        setConnectingProvider(null);
        toast.error(msg.message || 'LinkedIn authorization failed');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [refreshOverview, toast]);

  const openOAuthPopup = useCallback(
    async (
      provider: 'google' | 'linkedin',
      options?: { loginHint?: string; reconnectAccountId?: string },
    ) => {
      setConnectingProvider(provider);
      try {
        const params = new URLSearchParams({ origin: window.location.origin });
        if (options?.reconnectAccountId) {
          params.set('reconnectAccountId', options.reconnectAccountId);
        }
        if (provider === 'google') {
          if (options?.loginHint) params.set('loginHint', options.loginHint);
          if (permanentDeleteOptIn) params.set('permanentDeleteOptIn', 'true');
        }

        const endpoint =
          provider === 'google'
            ? `${API_ROUTES.ADMIN_CONNECTIONS_OAUTH_GOOGLE}?${params.toString()}`
            : `${API_ROUTES.ADMIN_CONNECTIONS_OAUTH_LINKEDIN}?${params.toString()}`;

        const res = await http.get<{ authUrl: string; redirectUri: string }>(endpoint);
        const popup = window.open(
          res.data.authUrl,
          `${provider}_oauth_popup`,
          'width=620,height=740,menubar=no,toolbar=no,status=no',
        );

        if (!popup) {
          setConnectingProvider(null);
          toast.error('Popup was blocked by your browser. Allow popups and try again.');
          return;
        }

        const timer = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(timer);
            setConnectingProvider(null);
            refreshOverview();
          }
        }, 600);
      } catch (err) {
        setConnectingProvider(null);
        toast.error(
          err instanceof Error
            ? err.message
            : `Unable to start ${provider === 'google' ? 'Google' : 'LinkedIn'} OAuth flow`,
        );
      }
    },
    [permanentDeleteOptIn, refreshOverview, toast],
  );

  const handleRefreshToken = async (account: ConnectedAccountDto) => {
    try {
      await http.post<ConnectedAccountDto>(API_ROUTES.ADMIN_CONNECTION_REFRESH(account.id));
      toast.success(`Refreshed token for ${account.email || account.name}`);
      await mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Token refresh failed');
      await mutate();
    }
  };

  const handleTestConnection = async (account: ConnectedAccountDto) => {
    try {
      const res = await http.post<{ ok: true; details: string }>(
        API_ROUTES.ADMIN_CONNECTION_TEST(account.id),
      );
      toast.success(res.data.details || 'Connection test succeeded');
      await mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Connection test failed');
      await mutate();
    }
  };

  const handleReconnect = async (account: ConnectedAccountDto) => {
    await openOAuthPopup(account.provider, {
      loginHint: account.provider === 'google' ? account.email || undefined : undefined,
      reconnectAccountId: account.id,
    });
  };

  const handleDisconnect = async (account: ConnectedAccountDto) => {
    try {
      await http.post(API_ROUTES.ADMIN_CONNECTION_DISCONNECT(account.id));
      toast.info(`Revoked and disconnected ${account.email || account.name}`);
      await mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to disconnect account');
    }
  };

  const handleToggleAlert = async (account: ConnectedAccountDto, next: boolean) => {
    const previous = data;
    if (data) {
      void mutate(
        {
          ...data,
          accounts: data.accounts.map((item) =>
            item.id === account.id ? { ...item, alertByEmail: next } : item,
          ),
        },
        { revalidate: false },
      );
    }

    try {
      await http.patch<ConnectedAccountDto>(API_ROUTES.ADMIN_CONNECTION_ITEM(account.id), {
        alertByEmail: next,
      });
      toast.success(
        next ? 'Email expiry alerts enabled' : 'Email expiry alerts disabled',
      );
      await mutate();
    } catch (err) {
      if (previous) {
        void mutate(previous, { revalidate: false });
      }
      toast.error(err instanceof Error ? err.message : 'Unable to update email alert setting');
    }
  };

  const handleRunDailyJobNow = async (batch: 'all' | 'batch-1' | 'batch-2' | 'batch-3' = 'all') => {
    setRunningDaily(true);
    try {
      const res = await http.post<{
        status: string;
        durationMs: number;
        deferredTasks?: string[];
      }>(API_ROUTES.ADMIN_CONNECTIONS_RUN_DAILY, { task: 'all', batch });
      const deferredNote =
        res.data.deferredTasks && res.data.deferredTasks.length > 0
          ? ` (${res.data.deferredTasks.length} deferred to next batch)`
          : '';
      toast.success(
        `Daily batch (${batch}) completed (${res.data.status}) in ${res.data.durationMs}ms${deferredNote}`,
      );
      await mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Daily job run failed');
    } finally {
      setRunningDaily(false);
    }
  };

  if (isLoading && !data) {
    return <ConnectionsSkeleton />;
  }

  if (error && !data) {
    return (
      <ErrorState
        title="Unable to load Connected Accounts"
        description={error.message}
        onRetry={() => void mutate()}
      />
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Connected Accounts &amp; Token Manager
            </h1>
            <Badge variant="accent">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              AES-256-GCM
            </Badge>
          </div>
          <p className="max-w-2xl text-sm text-[var(--text-muted)]">
            Central OAuth token vault shared by Mailboxes and LinkedIn Studio. Handles automatic
            5-minute proactive refresh, Redis lock concurrency protection, 401 retry, and daily
            health checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            className="min-h-11"
            isLoading={connectingProvider === 'google'}
            disabled={connectingProvider !== null}
            onClick={() => void openOAuthPopup('google')}
            leftIcon={<Mail className="h-4 w-4" />}
          >
            Connect Google (Gmail)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="min-h-11"
            isLoading={connectingProvider === 'linkedin'}
            disabled={connectingProvider !== null}
            onClick={() => void openOAuthPopup('linkedin')}
            leftIcon={<Share2 className="h-4 w-4" />}
          >
            Connect LinkedIn
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11"
            isLoading={isValidating}
            onClick={refreshOverview}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            aria-label="Reload connections"
          >
            Reload
          </Button>
        </div>
      </header>

      <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={permanentDeleteOptIn}
              onChange={(e) => setPermanentDeleteOptIn(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-solid)]"
            />
            <span>
              Request permanent delete Gmail scope (<code>https://mail.google.com/</code>) on next
              Google connect
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-muted)]">
            <Badge variant={data.oauthConfigured.google ? 'success' : 'warning'}>
              Google OAuth: {data.oauthConfigured.google ? 'Configured' : 'Missing Env'}
            </Badge>
            <Badge variant={data.oauthConfigured.linkedin ? 'success' : 'warning'}>
              LinkedIn OAuth: {data.oauthConfigured.linkedin ? 'Configured' : 'Missing Env'}
            </Badge>
          </div>
        </div>
        <div className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)] sm:flex-row sm:flex-wrap sm:gap-x-6">
          <span>
            Google Callback: <code className="text-[var(--text-secondary)]">{data.redirectUris.google}</code>
          </span>
          <span>
            LinkedIn Callback: <code className="text-[var(--text-secondary)]">{data.redirectUris.linkedin}</code>
          </span>
        </div>
      </div>

      <section aria-label="Connection health summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card variant="solid" padding="sm">
          <p className="text-xs text-[var(--text-muted)]">Total Connected</p>
          <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{data.summary.total}</p>
        </Card>
        <Card variant="solid" padding="sm">
          <p className="text-xs text-[var(--text-muted)]">Active &amp; Healthy</p>
          <p className="mt-1 text-2xl font-bold text-[var(--status-success)]">
            {data.summary.active}
          </p>
        </Card>
        <Card variant="solid" padding="sm">
          <p className="text-xs text-[var(--text-muted)]">Expiring Soon</p>
          <p className="mt-1 text-2xl font-bold text-[var(--status-warning)]">
            {data.summary.expiring}
          </p>
        </Card>
        <Card variant="solid" padding="sm">
          <p className="text-xs text-[var(--text-muted)]">Needs Reconnect / Error</p>
          <p className="mt-1 text-2xl font-bold text-[var(--status-danger)]">
            {data.summary.needsReconnect + data.summary.revoked + data.summary.error}
          </p>
        </Card>
      </section>

      <section aria-label="Connected OAuth accounts" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Connected Accounts ({data.accounts.length})
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Tokens are encrypted at rest and never sent to the browser
          </span>
        </div>

        {data.accounts.length === 0 ? (
          <EmptyState
            icon={<Link2 className="h-6 w-6" />}
            title="No external accounts connected yet"
            description="Connect a Google (Gmail) account for unified inbox & cleanup rules, or connect LinkedIn for direct and scheduled post publishing."
            action={
              <Button
                variant="primary"
                size="sm"
                className="min-h-11"
                isLoading={connectingProvider === 'google'}
                onClick={() => void openOAuthPopup('google')}
                leftIcon={<Mail className="h-4 w-4" />}
              >
                Connect Google (Gmail)
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {data.accounts.map((account) => (
              <ConnectionCard
                key={account.id}
                account={account}
                highlighted={reconnectTargetId === account.id}
                onRefresh={handleRefreshToken}
                onTest={handleTestConnection}
                onReconnect={handleReconnect}
                onDisconnect={handleDisconnect}
                onToggleAlert={handleToggleAlert}
              />
            ))}
          </div>
        )}
      </section>

      <CronHistoryTable
        runs={data.cronHistory}
        isRunningDaily={runningDaily}
        onRunDailyNow={handleRunDailyJobNow}
      />
    </div>
  );
}
