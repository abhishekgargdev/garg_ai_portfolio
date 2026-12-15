'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { History, Inbox, Link2, ShieldCheck } from 'lucide-react';
import { ErrorState, Tabs, useToast } from '@/components/ui';
import type { MailboxColorTagId } from '@/constants/mailboxes';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { HttpClientError, http } from '@/lib/http';
import { buildMailboxAuthHeaders, clearInMemoryMailboxToken, connectGmailWithPopup, initMailboxGoogleAuth } from '@/lib/mailboxes/google-client-auth';
import type {
  CleanupRuleCreateInput,
  CleanupRuleRecord,
  MailboxAccountRecord,
  MailboxesOverviewData,
} from '@/types/mailboxes';
import { AccountCardsStrip } from './account-cards-strip';
import { CleanupLogsTab } from './cleanup-logs-tab';
import { CleanupRulesTab } from './cleanup-rules-tab';
import { MailboxesSkeleton } from './mailboxes-skeleton';
import { RuleBuilderDrawer } from './rule-builder-drawer';
import { UnifiedInboxTab } from './unified-inbox-tab';

type MailboxTabId = 'inbox' | 'rules' | 'logs';

export function MailboxesWorkspace() {
  const { toast } = useToast();
  const [overview, setOverview] = useState<MailboxesOverviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MailboxTabId>('inbox');
  const [connectingEmail, setConnectingEmail] = useState<string | null>(null);
  const [refreshingAccountId, setRefreshingAccountId] = useState<string | null>(null);
  const [authVersion, setAuthVersion] = useState(0);
  const [logsRefreshKey, setLogsRefreshKey] = useState(0);

  const [ruleDrawerOpen, setRuleDrawerOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CleanupRuleRecord | null>(null);
  const [prefillSender, setPrefillSender] = useState<string | null>(null);
  const [initialPresetId, setInitialPresetId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const res = await http.get<MailboxesOverviewData>(API_ROUTES.ADMIN_MAILBOXES);
      setOverview(res.data);
      setLogsRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load mailboxes overview.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    const unsub = initMailboxGoogleAuth(() => setAuthVersion((v) => v + 1));

    const handleOAuthMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as { type?: string; message?: string; email?: string } | null;
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'GOOGLE_OAUTH_SUCCESS') {
        setConnectingEmail(null);
        toast({
          title: msg.email ? `Connected ${msg.email}` : 'Google account connected',
          description: 'Offline refresh token encrypted and synced with Mailboxes.',
          variant: 'success',
        });
        setAuthVersion((v) => v + 1);
        void loadOverview();
      } else if (msg.type === 'GOOGLE_OAUTH_ERROR') {
        setConnectingEmail(null);
        toast({
          title: 'Gmail connection failed',
          description: msg.message || 'Google authorization failed.',
          variant: 'error',
        });
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => {
      unsub();
      window.removeEventListener('message', handleOAuthMessage);
    };
  }, [loadOverview, toast]);

  const connectWithFirebasePopup = async (options: {
    permanentDeleteOptIn: boolean;
    loginHint?: string;
  }) => {
    const session = await connectGmailWithPopup(options);
    await http.post<MailboxAccountRecord>(
      API_ROUTES.ADMIN_MAILBOXES,
      {
        provider: 'gmail',
        email: session.email,
        displayName: session.displayName,
        avatarUrl: session.avatarUrl,
        scopes: session.scopes,
        permanentDeleteOptIn: options.permanentDeleteOptIn,
        accessToken: session.accessToken,
      },
      {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      },
    );

    toast({
      title: `Connected ${session.email}`,
      description: options.permanentDeleteOptIn
        ? 'Authorized with Gmail modify + permanent delete opt-in.'
        : 'Authorized with least-privilege gmail.modify (trash-only) scope.',
      variant: 'success',
    });
    setAuthVersion((v) => v + 1);
    await loadOverview();
  };

  const handleConnectGmail = async (options: {
    permanentDeleteOptIn: boolean;
    loginHint?: string;
    mode?: 'oauth' | 'firebase';
  }) => {
    setConnectingEmail(options.loginHint ?? '__new__');
    try {
      if (options.mode === 'firebase') {
        await connectWithFirebasePopup(options);
        setConnectingEmail(null);
        return;
      }

      try {
        const params = new URLSearchParams({ origin: window.location.origin });
        if (options.loginHint) params.set('loginHint', options.loginHint);
        if (options.permanentDeleteOptIn) params.set('permanentDeleteOptIn', 'true');

        const res = await http.get<{ authUrl: string; redirectUri: string }>(
          `${API_ROUTES.ADMIN_CONNECTIONS_OAUTH_GOOGLE}?${params.toString()}`,
        );
        const popup = window.open(
          res.data.authUrl,
          'google_oauth_popup',
          'width=620,height=740,menubar=no,toolbar=no,status=no',
        );
        if (!popup) {
          throw new Error('Popup was blocked by your browser. Allow popups and try again.');
        }

        const timer = window.setInterval(() => {
          if (popup.closed) {
            window.clearInterval(timer);
            setConnectingEmail(null);
            void loadOverview();
          }
        }, 600);
        return;
      } catch (oauthErr) {
        // Fall back to Firebase client popup only if server-side Google OAuth is not configured
        if (oauthErr instanceof HttpClientError && oauthErr.code === 'CONFIG_MISSING') {
          await connectWithFirebasePopup(options);
          setConnectingEmail(null);
          return;
        }
        throw oauthErr;
      }
    } catch (err) {
      setConnectingEmail(null);
      toast({
        title: 'Gmail connection failed',
        description: err instanceof Error ? err.message : 'Unable to complete Google OAuth popup.',
        variant: 'error',
      });
    }
  };

  const handleChangeColor = async (accountId: string, colorTag: MailboxColorTagId) => {
    const previous = overview;
    if (overview) {
      setOverview({
        ...overview,
        accounts: overview.accounts.map((a) => (a.id === accountId ? { ...a, colorTag } : a)),
      });
    }
    try {
      await http.patch<MailboxAccountRecord>(API_ROUTES.ADMIN_MAILBOX_ACCOUNT(accountId), {
        colorTag,
      });
    } catch (err) {
      setOverview(previous);
      toast({
        title: 'Color tag update failed',
        description: err instanceof Error ? err.message : 'Unable to update color tag.',
        variant: 'error',
      });
    }
  };

  const handleDisconnect = async (accountId: string) => {
    const target = overview?.accounts.find((a) => a.id === accountId);
    try {
      await http.delete(API_ROUTES.ADMIN_MAILBOX_ACCOUNT(accountId));
      if (target) clearInMemoryMailboxToken(target.email);
      toast({
        title: target ? `Disconnected ${target.email}` : 'Account disconnected',
        variant: 'success',
      });
      await loadOverview();
    } catch (err) {
      toast({
        title: 'Disconnect failed',
        description: err instanceof Error ? err.message : 'Unable to disconnect mailbox.',
        variant: 'error',
      });
    }
  };

  const handleRefreshAccounts = async (accountId?: string) => {
    setRefreshingAccountId(accountId ?? '__all__');
    try {
      const res = await http.post<{
        accounts: MailboxAccountRecord[];
        refreshedCount: number;
        errors: Array<{ accountId: string; email: string; message: string }>;
      }>(
        API_ROUTES.ADMIN_MAILBOX_ACCOUNTS_REFRESH,
        accountId ? { accountId } : {},
        { headers: buildMailboxAuthHeaders(), timeoutMs: 45_000 },
      );

      setOverview((prev) => (prev ? { ...prev, accounts: res.data.accounts } : prev));
      const errCount = res.data.errors.length;
      toast({
        title: `Refreshed ${res.data.refreshedCount} account(s)`,
        description:
          errCount > 0
            ? `${errCount} account(s) need attention: ${res.data.errors[0].email} (${res.data.errors[0].message})`
            : 'Live Gmail message & thread counts updated.',
        variant: errCount > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      toast({
        title: 'Account refresh failed',
        description: err instanceof Error ? err.message : 'Unable to refresh Gmail accounts.',
        variant: 'error',
      });
    } finally {
      setRefreshingAccountId(null);
    }
  };

  const handleSaveRule = async (input: CleanupRuleCreateInput, editingId?: string) => {
    if (editingId) {
      await http.patch<CleanupRuleRecord>(API_ROUTES.ADMIN_MAILBOX_RULE_ITEM(editingId), input);
      toast({ title: `Updated "${input.name}"`, variant: 'success' });
    } else {
      await http.post<CleanupRuleRecord>(API_ROUTES.ADMIN_MAILBOX_RULES, input);
      toast({
        title: `Created "${input.name}"`,
        description: 'First run is automatically enforced as a safe dry-run.',
        variant: 'success',
      });
    }
    await loadOverview();
  };

  const openCreateRuleFromSender = (senderEmail: string) => {
    setEditingRule(null);
    setPrefillSender(senderEmail);
    setRuleDrawerOpen(true);
    setActiveTab('rules');
  };

  if (isLoading) {
    return <MailboxesSkeleton />;
  }

  if (error || !overview) {
    return (
      <ErrorState
        title="Unable to load Mailboxes"
        description={error ?? 'An unexpected error occurred.'}
        onRetry={() => void loadOverview()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Mailboxes &amp; Auto-Cleanup
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Connect multiple Gmail accounts, inspect messages in a sandboxed unified inbox, and
            automate rule-based cleanup with dry-run verification and 30-day undo.
          </p>
        </div>
        <Link
          href={ADMIN_ROUTES.CONNECTIONS}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
        >
          <Link2 className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
          <span>Token Manager &amp; Health</span>
        </Link>
      </header>

      <AccountCardsStrip
        accounts={overview.accounts}
        connectingEmail={connectingEmail}
        refreshingAccountId={refreshingAccountId}
        googleRedirectUri={overview.googleRedirectUri}
        onConnectGmail={handleConnectGmail}
        onRefreshAccounts={handleRefreshAccounts}
        onChangeColor={handleChangeColor}
        onDisconnect={handleDisconnect}
      />

      <Tabs
        layoutGroupId="mailboxes-main-tabs"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as MailboxTabId)}
        tabs={[
          {
            id: 'inbox',
            label: 'Unified Inbox',
            icon: <Inbox className="h-3.5 w-3.5" />,
          },
          {
            id: 'rules',
            label: 'Cleanup Rules',
            icon: <ShieldCheck className="h-3.5 w-3.5" />,
            badge: overview.rules.length,
          },
          {
            id: 'logs',
            label: 'Cleanup Logs',
            icon: <History className="h-3.5 w-3.5" />,
            badge: overview.recentRunsCount,
          },
        ]}
      />

      {activeTab === 'inbox' && (
        <UnifiedInboxTab
          accounts={overview.accounts}
          authVersion={authVersion}
          onCreateRuleFromSender={openCreateRuleFromSender}
        />
      )}

      {activeTab === 'rules' && (
        <CleanupRulesTab
          accounts={overview.accounts}
          rules={overview.rules}
          settings={overview.settings}
          onRefreshOverview={loadOverview}
          onOpenNewRule={() => {
            setEditingRule(null);
            setPrefillSender(null);
            setInitialPresetId(null);
            setRuleDrawerOpen(true);
          }}
          onOpenSenderTrashRule={() => {
            setEditingRule(null);
            setPrefillSender(null);
            setInitialPresetId('specific-senders-all-trash');
            setRuleDrawerOpen(true);
          }}
          onEditRule={(rule) => {
            setEditingRule(rule);
            setPrefillSender(null);
            setInitialPresetId(null);
            setRuleDrawerOpen(true);
          }}
        />
      )}

      {activeTab === 'logs' && (
        <CleanupLogsTab
          accounts={overview.accounts}
          rules={overview.rules}
          refreshKey={logsRefreshKey}
        />
      )}

      <RuleBuilderDrawer
        open={ruleDrawerOpen}
        onClose={() => {
          setRuleDrawerOpen(false);
          setEditingRule(null);
          setPrefillSender(null);
          setInitialPresetId(null);
        }}
        accounts={overview.accounts}
        editingRule={editingRule}
        prefillSender={prefillSender}
        initialPresetId={initialPresetId}
        onSave={handleSaveRule}
      />
    </div>
  );
}
