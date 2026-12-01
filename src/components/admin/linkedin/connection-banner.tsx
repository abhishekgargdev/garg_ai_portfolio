'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Link2Off,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { Button, ConfirmDialog, useToast } from '@/components/ui';
import { http } from '@/lib/http';
import type { LinkedinConnectionStatus } from '@/types/linkedin';

export interface ConnectionBannerProps {
  status: LinkedinConnectionStatus | undefined;
  isLoading: boolean;
  onRefresh: () => void;
}

export function ConnectionBanner({ status, isLoading, onRefresh }: ConnectionBannerProps) {
  const toast = useToast();
  const [connecting, setConnecting] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [togglingApproval, setTogglingApproval] = useState(false);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; message?: string; memberName?: string } | null;
      if (!data || typeof data.type !== 'string') return;
      if (data.type === 'LINKEDIN_OAUTH_SUCCESS') {
        setConnecting(false);
        toast.success(
          data.memberName ? `Connected LinkedIn as ${data.memberName}` : 'LinkedIn connected',
        );
        onRefresh();
      } else if (data.type === 'LINKEDIN_OAUTH_ERROR') {
        setConnecting(false);
        toast.error(data.message || 'LinkedIn authorization failed');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRefresh, toast]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const origin = window.location.origin;
      const res = await http.get<{ authUrl: string; redirectUri: string }>(
        `${API_ROUTES.ADMIN_LINKEDIN_CONNECT}?origin=${encodeURIComponent(origin)}`,
      );
      const popup = window.open(
        res.data.authUrl,
        'linkedin_oauth_popup',
        'width=620,height=720,menubar=no,toolbar=no,status=no',
      );
      if (!popup) {
        setConnecting(false);
        toast.error('Popup was blocked by your browser. Allow popups and try again.');
        return;
      }
      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          setConnecting(false);
          onRefresh();
        }
      }, 600);
    } catch (err) {
      setConnecting(false);
      toast.error(err instanceof Error ? err.message : 'Unable to start LinkedIn OAuth flow');
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_DISCONNECT);
      toast.info('LinkedIn disconnected and encrypted token removed');
      setDisconnectOpen(false);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to disconnect LinkedIn');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleToggleApproval = async () => {
    if (!status) return;
    setTogglingApproval(true);
    try {
      const next = !status.approvalRequired;
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_STATUS, { approvalRequired: next });
      toast.success(
        next
          ? 'Approval gate enabled — scheduled posts require manual approval'
          : 'Approval gate disabled — scheduled posts publish automatically',
      );
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update approval setting');
    } finally {
      setTogglingApproval(false);
    }
  };

  const showExpiryBanner = Boolean(status && (status.expiringSoon || status.expired));

  return (
    <section
      aria-label="LinkedIn connection status"
      className="space-y-3"
    >
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] accent-gradient-bg text-[#050a14]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                  LinkedIn Studio
                </h1>
                {status?.connected ? (
                  <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Connected{status.memberName ? ` · ${status.memberName}` : ''}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                    <Link2Off className="h-3.5 w-3.5" />
                    {status?.expired ? 'Token Expired' : 'Not Connected'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {status?.connected && status.daysUntilExpiry !== null
                  ? `Encrypted AES-256-GCM token active · expires in ${status.daysUntilExpiry} day${status.daysUntilExpiry === 1 ? '' : 's'} (scopes: ${status.scopes.join(', ') || 'openid, profile, w_member_social'}).`
                  : 'Connect LinkedIn OAuth 2.0 (openid, profile, w_member_social) to publish directly, or use Copy to Clipboard + Open LinkedIn Composer anytime.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isLoading || togglingApproval}
              onClick={handleToggleApproval}
              aria-pressed={status?.approvalRequired ?? true}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck
                className={
                  status?.approvalRequired ?? true
                    ? 'h-4 w-4 text-[var(--accent-teal)]'
                    : 'h-4 w-4 text-[var(--text-muted)]'
                }
              />
              <span>
                Approval required: {(status?.approvalRequired ?? true) ? 'ON' : 'OFF'}
              </span>
            </button>

            {status?.connected ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={connecting}
                  onClick={handleConnect}
                  leftIcon={<Link2 className="h-4 w-4" />}
                >
                  Reconnect
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDisconnectOpen(true)}
                  leftIcon={<Link2Off className="h-4 w-4" />}
                >
                  Disconnect
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="sm"
                isLoading={connecting}
                onClick={handleConnect}
                leftIcon={<Link2 className="h-4 w-4" />}
              >
                Connect LinkedIn
              </Button>
            )}

            <Link
              href={ADMIN_ROUTES.CONNECTIONS}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
            >
              <Link2 className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
              <span>Token Manager</span>
            </Link>

            <a
              href="https://www.linkedin.com/feed/?shareActive=true"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
            >
              <span>Open LinkedIn Composer</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {showExpiryBanner && status && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              {status.expired
                ? 'Your LinkedIn OAuth token has expired. Reconnect now to resume direct and scheduled publishing (standard LinkedIn apps do not issue refresh tokens).'
                : `Token expires in ${status.daysUntilExpiry} day${status.daysUntilExpiry === 1 ? '' : 's'}, reconnect soon to keep scheduled publishing running uninterrupted.`}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={connecting}
            onClick={handleConnect}
            className="shrink-0"
          >
            Reconnect LinkedIn
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        onConfirm={handleDisconnect}
        isLoading={disconnecting}
        title="Disconnect LinkedIn?"
        description="This removes your encrypted LinkedIn OAuth token. Scheduled posts will remain saved as drafts/scheduled until you reconnect or copy them manually."
        confirmLabel="Disconnect"
        variant="danger"
      />
    </section>
  );
}
