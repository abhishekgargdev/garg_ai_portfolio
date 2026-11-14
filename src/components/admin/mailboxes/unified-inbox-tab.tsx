'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckSquare,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  useToast,
} from '@/components/ui';
import {
  MAILBOX_CATEGORIES,
  MAILBOX_COLOR_TAGS,
  type BulkEmailAction,
} from '@/constants/mailboxes';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { buildMailboxAuthHeaders } from '@/lib/mailboxes/google-client-auth';
import { cn, formatRelativeTime } from '@/lib/utils';
import type {
  MailboxAccountRecord,
  MailboxMessageDetail,
  MailboxMessageSummary,
  UnifiedInboxResponseData,
} from '@/types/mailboxes';
import { UnifiedInboxSkeleton } from './mailboxes-skeleton';
import { MessageViewerDrawer } from './message-viewer-drawer';

export interface UnifiedInboxTabProps {
  accounts: MailboxAccountRecord[];
  authVersion: number;
  onCreateRuleFromSender: (senderEmail: string) => void;
}

interface PendingBulkState {
  action: BulkEmailAction;
  labelName?: string;
}

export function UnifiedInboxTab({
  accounts,
  authVersion,
  onCreateRuleFromSender,
}: UnifiedInboxTabProps) {
  const { toast } = useToast();
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [queryText, setQueryText] = useState('');
  const [senderFilter, setSenderFilter] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [olderThanDays, setOlderThanDays] = useState<string>('0');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [hasAttachment, setHasAttachment] = useState(false);

  const [messages, setMessages] = useState<MailboxMessageSummary[]>([]);
  const [nextPageTokens, setNextPageTokens] = useState<Record<string, string | null>>({});
  const [hasMore, setHasMore] = useState(false);
  const [accountErrors, setAccountErrors] = useState<UnifiedInboxResponseData['accountErrors']>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [pendingBulk, setPendingBulk] = useState<PendingBulkState | null>(null);
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [labelDraft, setLabelDraft] = useState('');
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  const [viewerTarget, setViewerTarget] = useState<MailboxMessageSummary | null>(null);
  const [viewerDetail, setViewerDetail] = useState<MailboxMessageDetail | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const accountIdsParam = selectedAccountIds.join(',');

  const fetchMessages = useCallback(
    async (append: boolean, tokensOverride?: Record<string, string | null>) => {
      if (accounts.length === 0) {
        setMessages([]);
        setHasMore(false);
        setAccountErrors([]);
        return;
      }

      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
        setError(null);
      }

      try {
        const params = new URLSearchParams();
        if (accountIdsParam) params.set('accountIds', accountIdsParam);
        if (queryText.trim()) params.set('q', queryText.trim());
        if (senderFilter.trim()) params.set('sender', senderFilter.trim());
        if (category !== 'all') params.set('category', category);
        if (Number(olderThanDays) > 0) params.set('olderThanDays', olderThanDays);
        if (unreadOnly) params.set('unreadOnly', 'true');
        if (hasAttachment) params.set('hasAttachment', 'true');
        if (append && tokensOverride && Object.keys(tokensOverride).length > 0) {
          params.set('pageTokens', JSON.stringify(tokensOverride));
        }

        const res = await http.get<UnifiedInboxResponseData>(
          `${API_ROUTES.ADMIN_MAILBOX_MESSAGES}?${params.toString()}`,
          { headers: buildMailboxAuthHeaders() },
        );

        setMessages((prev) => {
          if (!append) return res.data.messages;
          const seen = new Set(prev.map((m) => `${m.accountId}:${m.id}`));
          const additions = res.data.messages.filter((m) => !seen.has(`${m.accountId}:${m.id}`));
          return [...prev, ...additions];
        });
        setNextPageTokens(res.data.nextPageTokens);
        setHasMore(res.data.hasMore);
        setAccountErrors(res.data.accountErrors);
        if (!append) setSelectedKeys(new Set());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch Gmail messages.');
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [
      accounts.length,
      accountIdsParam,
      queryText,
      senderFilter,
      category,
      olderThanDays,
      unreadOnly,
      hasAttachment,
    ],
  );

  useEffect(() => {
    void fetchMessages(false);
  }, [fetchMessages, authVersion]);

  const loadMessageDetail = useCallback(async (summary: MailboxMessageSummary) => {
    setViewerTarget(summary);
    setViewerDetail(null);
    setViewerError(null);
    setViewerLoading(true);
    try {
      const res = await http.get<MailboxMessageDetail>(
        API_ROUTES.ADMIN_MAILBOX_MESSAGE_DETAIL(summary.accountId, summary.id),
        { headers: buildMailboxAuthHeaders() },
      );
      setViewerDetail(res.data);
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'Unable to fetch message body.');
    } finally {
      setViewerLoading(false);
    }
  }, []);

  const toggleAccountChip = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleMessageKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allSelected = messages.length > 0 && selectedKeys.size === messages.length;
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(messages.map((m) => `${m.accountId}:${m.id}`)));
    }
  };

  const selectedItems = useMemo(
    () => messages.filter((m) => selectedKeys.has(`${m.accountId}:${m.id}`)),
    [messages, selectedKeys],
  );

  const executeBulkAction = async (
    action: BulkEmailAction,
    targets: MailboxMessageSummary[],
    labelName?: string,
  ) => {
    if (targets.length === 0) return;
    setIsBulkRunning(true);
    try {
      const res = await http.post<{ affected: number; errors: string[] }>(
        API_ROUTES.ADMIN_MAILBOX_MESSAGES_BULK,
        {
          action,
          labelName,
          items: targets.map((m) => ({ accountId: m.accountId, messageId: m.id })),
        },
        { headers: buildMailboxAuthHeaders() },
      );

      if (res.data.errors.length > 0) {
        toast({
          title: 'Completed with warnings',
          description: res.data.errors.join(' | '),
          variant: 'warning',
        });
      } else {
        toast({
          title: `Updated ${res.data.affected} email(s)`,
          description: `Action "${action.replace('_', ' ')}" completed.`,
          variant: 'success',
        });
      }

      if (action === 'trash' || action === 'archive') {
        const removed = new Set(targets.map((m) => `${m.accountId}:${m.id}`));
        setMessages((prev) => prev.filter((m) => !removed.has(`${m.accountId}:${m.id}`)));
        setSelectedKeys(new Set());
      } else if (action === 'mark_read' || action === 'mark_unread') {
        const affectedSet = new Set(targets.map((m) => `${m.accountId}:${m.id}`));
        setMessages((prev) =>
          prev.map((m) =>
            affectedSet.has(`${m.accountId}:${m.id}`)
              ? { ...m, unread: action === 'mark_unread' }
              : m,
          ),
        );
      }
    } catch (err) {
      toast({
        title: 'Bulk action failed',
        description: err instanceof Error ? err.message : 'Unable to apply action.',
        variant: 'error',
      });
    } finally {
      setIsBulkRunning(false);
      setPendingBulk(null);
    }
  };

  const handleConfirmLabel = () => {
    if (!labelDraft.trim()) return;
    setLabelModalOpen(false);
    setPendingBulk({ action: 'add_label', labelName: labelDraft.trim() });
  };

  const bulkActionLabel = pendingBulk
    ? pendingBulk.action === 'add_label'
      ? `Add label "${pendingBulk.labelName}"`
      : pendingBulk.action.replace('_', ' ')
    : '';

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedAccountIds([])}
            className={cn(
              'min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
              selectedAccountIds.length === 0
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
            )}
          >
            All Accounts ({accounts.length})
          </button>
          {accounts.map((acc) => {
            const colorInfo =
              MAILBOX_COLOR_TAGS.find((c) => c.id === acc.colorTag) ?? MAILBOX_COLOR_TAGS[0];
            const active = selectedAccountIds.includes(acc.id);
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => toggleAccountChip(acc.id)}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? colorInfo.badgeClass
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', colorInfo.dotClass)} />
                <span>{acc.email}</span>
              </button>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            isLoading={isLoading}
            onClick={() => void fetchMessages(false)}
          >
            Refresh
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder='Gmail search syntax (e.g., from:github "pull request")'
              aria-label="Search Gmail messages"
              className="pl-9"
            />
          </div>
          <div className="md:col-span-3">
            <Input
              value={senderFilter}
              onChange={(e) => setSenderFilter(e.target.value)}
              placeholder="Filter sender..."
              aria-label="Filter by sender"
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Filter by Gmail category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: 'all', label: 'All categories' },
                ...MAILBOX_CATEGORIES.map((c) => ({
                  value: c,
                  label: c.charAt(0).toUpperCase() + c.slice(1),
                })),
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Filter by age"
              value={olderThanDays}
              onChange={(e) => setOlderThanDays(e.target.value)}
              options={[
                { value: '0', label: 'Any age' },
                { value: '7', label: 'Older than 7d' },
                { value: '14', label: 'Older than 14d' },
                { value: '30', label: 'Older than 30d' },
                { value: '90', label: 'Older than 90d' },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            className={cn(
              'min-h-9 rounded-[var(--radius-sm)] border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
              unreadOnly
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
            )}
          >
            Unread only
          </button>
          <button
            type="button"
            onClick={() => setHasAttachment((v) => !v)}
            className={cn(
              'min-h-9 rounded-[var(--radius-sm)] border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
              hasAttachment
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
            )}
          >
            Has attachment
          </button>
        </div>
      </Card>

      {accountErrors.length > 0 && (
        <div className="space-y-2">
          {accountErrors.map((accErr) => (
            <div
              key={accErr.accountId}
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-4 py-3 text-xs text-[var(--status-warning)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>{accErr.email}:</strong> {accErr.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {selectedItems.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-2 border-[var(--border-accent)] bg-[var(--accent-soft)] py-3">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {selectedItems.length} message(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => setPendingBulk({ action: 'trash' })}
            >
              Trash
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Archive className="h-3.5 w-3.5" />}
              onClick={() => setPendingBulk({ action: 'archive' })}
            >
              Archive
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<MailOpen className="h-3.5 w-3.5" />}
              onClick={() => setPendingBulk({ action: 'mark_read' })}
            >
              Mark read
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Mail className="h-3.5 w-3.5" />}
              onClick={() => setPendingBulk({ action: 'mark_unread' })}
            >
              Mark unread
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Tag className="h-3.5 w-3.5" />}
              onClick={() => {
                setLabelDraft('');
                setLabelModalOpen(true);
              }}
            >
              Add label
            </Button>
            {selectedItems.length === 1 && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() => onCreateRuleFromSender(selectedItems[0].fromEmail)}
              >
                Create rule from sender
              </Button>
            )}
          </div>
        </Card>
      )}

      {isLoading ? (
        <UnifiedInboxSkeleton />
      ) : error ? (
        <ErrorState
          title="Unable to load unified inbox"
          description={error}
          onRetry={() => void fetchMessages(false)}
        />
      ) : messages.length === 0 ? (
        <EmptyState
          icon={<Mail className="h-6 w-6" />}
          title={accounts.length === 0 ? 'Connect a Gmail account first' : 'No matching emails'}
          description={
            accounts.length === 0
              ? 'Use the Connect Gmail Account button above to authorize one or more mailboxes.'
              : 'Adjust your search query or filters, or click Reconnect on an account card if its session expired.'
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex min-h-9 items-center gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {allSelected ? <CheckSquare className="h-4 w-4 text-[var(--accent-solid)]" /> : <Square className="h-4 w-4" />}
              <span>{allSelected ? 'Deselect all' : 'Select all'}</span>
            </button>
            <span className="tabular-numerals">{messages.length} loaded</span>
          </div>

          <ul className="divide-y divide-[var(--border-subtle)]">
            {messages.map((msg) => {
              const key = `${msg.accountId}:${msg.id}`;
              const isSelected = selectedKeys.has(key);
              const colorInfo =
                MAILBOX_COLOR_TAGS.find((c) => c.id === msg.accountColorTag) ??
                MAILBOX_COLOR_TAGS[0];

              return (
                <li
                  key={key}
                  className={cn(
                    'flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]/70',
                    isSelected && 'bg-[var(--accent-soft)]/50',
                  )}
                >
                  <button
                    type="button"
                    aria-label={`Select message ${msg.subject}`}
                    onClick={() => toggleMessageKey(key)}
                    className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4 w-4 text-[var(--accent-solid)]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void loadMessageDetail(msg)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn('h-2.5 w-2.5 shrink-0 rounded-full', colorInfo.dotClass)}
                        title={msg.accountEmail}
                      />
                      <span
                        className={cn(
                          'truncate text-sm',
                          msg.unread
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-secondary)]',
                        )}
                      >
                        {msg.fromName || msg.fromEmail}
                      </span>
                      <Badge variant="neutral" className="hidden sm:inline-flex">
                        {msg.accountEmail}
                      </Badge>
                      {msg.starred && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                      )}
                      {msg.hasAttachment && (
                        <Paperclip className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      )}
                      <span className="ml-auto shrink-0 text-xs text-[var(--text-muted)]">
                        {formatRelativeTime(msg.date)}
                      </span>
                    </div>
                    <p
                      className={cn(
                        'mt-1 truncate text-sm',
                        msg.unread
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]',
                      )}
                    >
                      {msg.subject}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)]">
                      {msg.snippet}
                    </p>
                  </button>

                  <Button
                    variant="ghost"
                    size="sm"
                    title="Create cleanup rule from this sender"
                    aria-label={`Create cleanup rule from ${msg.fromEmail}`}
                    onClick={() => onCreateRuleFromSender(msg.fromEmail)}
                    className="hidden shrink-0 sm:inline-flex"
                  >
                    <Sparkles className="h-4 w-4 text-[var(--accent-solid)]" />
                  </Button>
                </li>
              );
            })}
          </ul>

          {hasMore && (
            <div className="flex justify-center border-t border-[var(--border-subtle)] p-4">
              <Button
                variant="secondary"
                size="sm"
                isLoading={isLoadingMore}
                onClick={() => void fetchMessages(true, nextPageTokens)}
              >
                Load more emails
              </Button>
            </div>
          )}
        </Card>
      )}

      <MessageViewerDrawer
        open={Boolean(viewerTarget)}
        onClose={() => {
          setViewerTarget(null);
          setViewerDetail(null);
        }}
        message={viewerDetail}
        isLoading={viewerLoading}
        error={viewerError}
        onRetry={() => {
          if (viewerTarget) void loadMessageDetail(viewerTarget);
        }}
        onQuickAction={async (action) => {
          if (!viewerTarget) return;
          await executeBulkAction(action, [viewerTarget]);
        }}
        onCreateRuleFromSender={onCreateRuleFromSender}
      />

      <Modal
        open={labelModalOpen}
        onClose={() => setLabelModalOpen(false)}
        title="Add Gmail Label"
        description={`Apply a label to ${selectedItems.length} selected message(s).`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setLabelModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!labelDraft.trim()}
              onClick={handleConfirmLabel}
            >
              Continue
            </Button>
          </>
        }
      >
        <Input
          value={labelDraft}
          onChange={(e) => setLabelDraft(e.target.value)}
          placeholder="e.g., Follow-Up or Receipts"
          aria-label="Gmail label name"
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingBulk)}
        onClose={() => setPendingBulk(null)}
        onConfirm={() => {
          if (pendingBulk) {
            void executeBulkAction(pendingBulk.action, selectedItems, pendingBulk.labelName);
          }
        }}
        isLoading={isBulkRunning}
        title={`Confirm bulk action: ${bulkActionLabel}`}
        description={`Apply "${bulkActionLabel}" to ${selectedItems.length} selected Gmail message(s)?${
          pendingBulk?.action === 'trash'
            ? ' Trashed messages remain recoverable in Gmail Trash for 30 days.'
            : ''
        }`}
        confirmLabel={`Apply to ${selectedItems.length} message(s)`}
        variant={pendingBulk?.action === 'trash' ? 'danger' : 'primary'}
      />
    </div>
  );
}
