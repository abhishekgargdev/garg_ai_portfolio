'use client';

import Image from 'next/image';
import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Modal,
  Switch,
} from '@/components/ui';
import {
  MAILBOX_COLOR_TAGS,
  type MailboxAccountStatus,
  type MailboxColorTagId,
} from '@/constants/mailboxes';
import { hasInMemoryMailboxToken } from '@/lib/mailboxes/google-client-auth';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { MailboxAccountRecord } from '@/types/mailboxes';
import { GoogleSignInButton } from './google-sign-in-button';

export interface AccountCardsStripProps {
  accounts: MailboxAccountRecord[];
  connectingEmail: string | null;
  refreshingAccountId: string | null;
  googleRedirectUri?: string;
  onConnectGmail: (options: {
    permanentDeleteOptIn: boolean;
    loginHint?: string;
    mode?: 'oauth' | 'firebase';
  }) => Promise<void>;
  onRefreshAccounts: (accountId?: string) => Promise<void>;
  onChangeColor: (accountId: string, colorTag: MailboxColorTagId) => Promise<void>;
  onDisconnect: (accountId: string) => Promise<void>;
}

const STATUS_BADGE_MAP: Record<
  MailboxAccountStatus,
  { label: string; variant: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  connected: { label: 'Connected', variant: 'success' },
  needs_reconnect: { label: 'Needs reconnect', variant: 'warning' },
  token_revoked: { label: 'Token revoked', variant: 'danger' },
  error: { label: 'Sync error', variant: 'danger' },
};

export function AccountCardsStrip({
  accounts,
  connectingEmail,
  refreshingAccountId,
  googleRedirectUri,
  onConnectGmail,
  onRefreshAccounts,
  onChangeColor,
  onDisconnect,
}: AccountCardsStripProps) {
  const totalMessagesAll = accounts.reduce((sum, a) => sum + (a.messagesTotal || 0), 0);
  const totalThreadsAll = accounts.reduce((sum, a) => sum + (a.threadsTotal || 0), 0);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [permanentDeleteOptIn, setPermanentDeleteOptIn] = useState(false);
  const [disconnectTarget, setDisconnectTarget] = useState<MailboxAccountRecord | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  const handleCopyRedirectUri = async () => {
    if (!googleRedirectUri) return;
    try {
      await navigator.clipboard.writeText(googleRedirectUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Ignore clipboard permissions errors
    }
  };

  const handleConfirmConnect = async (mode: 'oauth' | 'firebase' = 'oauth') => {
    await onConnectGmail({ permanentDeleteOptIn, mode });
    setConnectModalOpen(false);
    setPermanentDeleteOptIn(false);
  };

  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) return;
    setIsDisconnecting(true);
    try {
      await onDisconnect(disconnectTarget.id);
      setDisconnectTarget(null);
    } finally {
      setIsDisconnecting(false);
    }
  };

  return (
    <section aria-label="Connected Gmail accounts" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Connected Accounts ({accounts.length})
            </h2>
            {accounts.length > 0 && (
              <Badge variant="neutral">
                {totalMessagesAll.toLocaleString()} msgs · {totalThreadsAll.toLocaleString()} threads
              </Badge>
            )}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Connect multiple Gmail accounts with least-privilege scopes (`gmail.modify` by default) or refresh live message counts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              isLoading={refreshingAccountId === '__all__'}
              disabled={refreshingAccountId !== null}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void onRefreshAccounts()}
            >
              Refresh Accounts
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setConnectModalOpen(true)}
          >
            Connect Gmail Account
          </Button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                No Gmail accounts connected yet
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Authorize one or more Gmail accounts to browse a unified inbox and run dry-run verified cleanup rules.
              </p>
            </div>
          </div>
          <GoogleSignInButton
            onClick={() => setConnectModalOpen(true)}
            isLoading={connectingEmail === '__new__'}
            label="Connect Gmail with Google"
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => {
            const colorInfo =
              MAILBOX_COLOR_TAGS.find((c) => c.id === account.colorTag) ?? MAILBOX_COLOR_TAGS[0];
            const statusMeta = STATUS_BADGE_MAP[account.status];
            const hasLiveSession = hasInMemoryMailboxToken(account.email);
            const isReconnecting = connectingEmail === account.email;

            return (
              <Card key={account.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative h-11 w-11 shrink-0">
                        {account.avatarUrl ? (
                          <Image
                            src={account.avatarUrl}
                            alt={account.displayName || account.email}
                            width={44}
                            height={44}
                            referrerPolicy="no-referrer"
                            className="h-11 w-11 rounded-full border border-[var(--border-subtle)] object-cover"
                          />
                        ) : (
                          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--text-primary)]">
                            {(account.displayName || account.email).slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-surface)]',
                            colorInfo.dotClass,
                          )}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {account.displayName || account.email}
                        </p>
                        <p className="truncate text-xs text-[var(--text-muted)]">{account.email}</p>
                      </div>
                    </div>
                    <Badge variant={statusMeta.variant}>
                      {statusMeta.label}
                    </Badge>
                  </div>

                  {account.status !== 'connected' && account.statusReason && (
                    <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] px-2.5 py-2 text-xs text-[var(--status-warning)]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{account.statusReason}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span className="tabular-numerals">
                      {account.messagesTotal.toLocaleString()} messages
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-numerals">
                      {account.threadsTotal.toLocaleString()} threads
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {account.lastSyncAt
                        ? `Synced ${formatRelativeTime(account.lastSyncAt)}`
                        : 'Not synced yet'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {account.permanentDeleteGranted ? (
                      <Badge variant="warning">
                        <ShieldAlert className="h-3 w-3" />
                        Permanent delete enabled
                      </Badge>
                    ) : (
                      <Badge variant="neutral">
                        <ShieldCheck className="h-3 w-3" />
                        Trash-only scope
                      </Badge>
                    )}
                    {hasLiveSession ? (
                      <Badge variant="accent">
                        <CheckCircle2 className="h-3 w-3" />
                        Session active
                      </Badge>
                    ) : (
                      <Badge variant="neutral">
                        Click Reconnect for live view
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center gap-1.5" role="group" aria-label="Account color tag">
                    {MAILBOX_COLOR_TAGS.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => onChangeColor(account.id, tag.id)}
                        aria-label={`Set ${account.email} color to ${tag.label}`}
                        aria-pressed={account.colorTag === tag.id}
                        className={cn(
                          'h-5 w-5 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                          tag.dotClass,
                          account.colorTag === tag.id
                            ? 'scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : 'opacity-50 hover:opacity-100',
                        )}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Refresh live Gmail count & status"
                      aria-label={`Refresh ${account.email}`}
                      isLoading={refreshingAccountId === account.id || refreshingAccountId === '__all__'}
                      disabled={refreshingAccountId !== null}
                      onClick={() => void onRefreshAccounts(account.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={isReconnecting}
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                      onClick={() =>
                        onConnectGmail({
                          permanentDeleteOptIn: account.permanentDeleteGranted,
                          loginHint: account.email,
                        })
                      }
                    >
                      Reconnect
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Disconnect ${account.email}`}
                      onClick={() => setDisconnectTarget(account)}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--status-danger)]" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        title="Connect a Gmail account"
        description="Authorize Gmail via Google OAuth 2.0. Access tokens stay strictly in memory for this browser session."
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-secondary)] space-y-1.5">
            <p className="font-medium text-[var(--text-primary)]">Default Scope: gmail.modify</p>
            <p>
              Allows reading messages, applying labels, archiving, and moving unwanted emails to
              Trash (recoverable for 30 days). Does NOT allow permanent deletion.
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] p-3.5">
            <Switch
              id="opt-in-permanent-delete"
              checked={permanentDeleteOptIn}
              onChange={setPermanentDeleteOptIn}
              label="Opt-in to Permanent Delete (https://mail.google.com/)"
              description="Only enable if you explicitly plan to run rules with the irreversible Delete action. Otherwise keep off."
            />
          </div>

          {googleRedirectUri && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[var(--text-primary)]">
                  Authorized OAuth Redirect URI
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyRedirectUri()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-teal)] hover:underline cursor-pointer"
                >
                  {copiedUri ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedUri ? 'Copied' : 'Copy URI'}
                </button>
              </div>
              <code className="block break-all rounded bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                {googleRedirectUri}
              </code>
              <p className="text-[11px] text-[var(--text-muted)]">
                Ensure this exact URI is listed under Google Cloud Console → OAuth 2.0 Client →
                Authorized redirect URIs to prevent <code>redirect_uri_mismatch</code>.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setConnectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              isLoading={connectingEmail === '__new__'}
              onClick={() => void handleConfirmConnect('firebase')}
            >
              Firebase Popup (Session)
            </Button>
            <GoogleSignInButton
              onClick={() => void handleConfirmConnect('oauth')}
              isLoading={connectingEmail === '__new__'}
              label="Connect with Google OAuth"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={handleConfirmDisconnect}
        isLoading={isDisconnecting}
        title="Disconnect Gmail account?"
        description={
          disconnectTarget
            ? `Disconnect ${disconnectTarget.email} from Mailboxes? Its stored credentials and active session token will be removed immediately. Existing cleanup logs remain for audit history.`
            : ''
        }
        confirmLabel="Disconnect account"
        variant="danger"
      />
    </section>
  );
}
