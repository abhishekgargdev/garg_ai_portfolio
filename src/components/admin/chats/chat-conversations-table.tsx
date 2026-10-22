'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Download,
  Flag,
  MessageSquare,
  Sparkles,
  Square,
  Star,
  Trash2,
} from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { formatShortDate } from '@/lib/utils';
import { useApi, useDebounce } from '@/hooks';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Pagination,
  TableSkeleton,
  Tooltip,
  useToast,
} from '@/components/ui';
import {
  ChatFiltersBar,
  DEFAULT_CHAT_FILTERS,
  type ChatFilterState,
} from '@/components/admin/chats/chat-filters-bar';
import type { AdminChatListItem, AdminChatListResponse } from '@/types/chatbot';

export interface ChatConversationsTableProps {
  onSelectConversation: (id: string) => void;
  onLiveCountChange?: (count: number) => void;
  refreshSignal?: number;
}

function buildQueryString(filters: ChatFilterState, page: number, format?: 'csv' | 'json'): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', '20');
  params.set('sortBy', filters.sortBy);
  params.set('sortOrder', filters.sortOrder);
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.hasQuery !== 'all') params.set('hasQuery', filters.hasQuery);
  if (filters.unanswered !== 'all') params.set('unanswered', filters.unanswered);
  if (filters.flagged !== 'all') params.set('flagged', filters.flagged);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.rating) params.set('rating', filters.rating);
  if (filters.country) params.set('country', filters.country);
  if (filters.device !== 'all') params.set('device', filters.device);
  if (filters.pageUrl) params.set('pageUrl', filters.pageUrl);
  if (format) params.set('format', format);
  return params.toString();
}

export function ChatConversationsTable({
  onSelectConversation,
  onLiveCountChange,
  refreshSignal = 0,
}: ChatConversationsTableProps) {
  const { toast } = useToast();
  const [filters, setFilters] = useState<ChatFilterState>(DEFAULT_CHAT_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const debouncedSearch = useDebounce(filters.search, 300);
  const effectiveFilters = useMemo(
    () => ({ ...filters, search: debouncedSearch }),
    [filters, debouncedSearch],
  );

  const queryString = useMemo(
    () => buildQueryString(effectiveFilters, page),
    [effectiveFilters, page],
  );

  const { data, error, isLoading, mutate } = useApi<AdminChatListResponse>(
    `${API_ROUTES.ADMIN_CHATS}?${queryString}&_r=${refreshSignal}`,
    {
      refreshInterval: 10_000,
      onSuccess: (res) => {
        onLiveCountChange?.(res.data.liveCount);
      },
    },
  );

  const items = data?.items ?? [];
  const allSelected = items.length > 0 && items.every((item) => selectedIds.includes(item.id));

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((item) => item.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const runBulkAction = async (action: 'delete' | 'flag' | 'unflag' | 'mark_reviewed') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await apiClient.post(API_ROUTES.ADMIN_CHATS_BULK, {
        ids: selectedIds,
        action,
      });
      toast({
        title: `Updated ${selectedIds.length} conversation(s)`,
        variant: 'success',
      });
      setSelectedIds([]);
      setConfirmDeleteOpen(false);
      await mutate();
    } catch (err) {
      toast({
        title: 'Bulk action failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExport = (format: 'csv' | 'json') => {
    const qs = buildQueryString(effectiveFilters, 1, format);
    window.location.assign(`${API_ROUTES.ADMIN_CHATS_EXPORT}?${qs}`);
  };

  return (
    <div className="space-y-4">
      <ChatFiltersBar
        filters={filters}
        countries={data?.facets.countries ?? []}
        pages={data?.facets.pages ?? []}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={() => {
          setFilters(DEFAULT_CHAT_FILTERS);
          setPage(1);
        }}
      />

      {/* Toolbar: Bulk Actions + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 ? (
            <>
              <span className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                {selectedIds.length} selected
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={bulkBusy}
                onClick={() => void runBulkAction('mark_reviewed')}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              >
                Mark reviewed
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={bulkBusy}
                onClick={() => void runBulkAction('flag')}
                leftIcon={<Flag className="h-3.5 w-3.5" />}
              >
                Flag
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={bulkBusy}
                onClick={() => setConfirmDeleteOpen(true)}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Delete
              </Button>
            </>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">
              Auto-refreshes every 10s · Emails &amp; phones masked until transcript is opened
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handleExport('csv')}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Export CSV
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleExport('json')}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            JSON
          </Button>
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <ErrorState
          title="Unable to load conversations"
          description={error.message}
          onRetry={() => void mutate()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="No chat conversations found"
          description="Visitor chats matching your filters will appear here automatically."
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFilters(DEFAULT_CHAT_FILTERS);
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                <th className="w-11 px-3 py-3">
                  <button
                    type="button"
                    aria-label={allSelected ? 'Deselect all' : 'Select all'}
                    onClick={toggleAll}
                    className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {allSelected ? (
                      <CheckSquare className="h-4 w-4 text-[var(--accent-solid)]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="px-3 py-3">Visitor</th>
                <th className="px-3 py-3">First Question &amp; Summary</th>
                <th className="px-3 py-3">Signals</th>
                <th className="px-3 py-3 text-right">Msgs</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {items.map((item: AdminChatListItem) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <tr
                    key={item.id}
                    className="group transition-colors hover:bg-[var(--bg-elevated)]/50"
                  >
                    <td className="px-3 py-3 align-top">
                      <button
                        type="button"
                        aria-label={`Select ${item.visitorLabel}`}
                        onClick={() => toggleOne(item.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-[var(--accent-solid)]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(item.id)}
                        className="text-left focus-visible:outline-none focus-visible:underline cursor-pointer"
                      >
                        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-solid)]">
                          {item.isLive ? (
                            <span
                              title="Active in last 5 minutes"
                              className="h-2 w-2 shrink-0 rounded-full bg-[var(--status-success)]"
                            />
                          ) : null}
                          <span>{item.visitorLabel}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {item.countryCode} · {item.device} · {item.pageUrl}
                        </div>
                      </button>
                    </td>

                    <td className="max-w-md px-3 py-3 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(item.id)}
                        className="block w-full text-left cursor-pointer"
                      >
                        <p className="line-clamp-2 text-sm text-[var(--text-primary)] break-words">
                          {item.firstQuestionSnippet || '(No user message yet)'}
                        </p>
                      </button>
                      {item.summary ? (
                        <div className="mt-1">
                          <Tooltip content={item.summary.slice(0, 140)} side="top">
                            <span className="inline-flex items-center gap-1 text-xs text-[var(--accent-solid)]">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              <span className="max-w-[260px] truncate">{item.summary}</span>
                            </span>
                          </Tooltip>
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {item.queryId ? <Badge variant="accent">Query sent</Badge> : null}
                        {item.flags.unanswered ? <Badge variant="warning">Unanswered</Badge> : null}
                        {item.flags.offTopic ? <Badge variant="neutral">Off-topic</Badge> : null}
                        {item.flags.injectionAttempt ? (
                          <Badge variant="danger">Injection</Badge>
                        ) : null}
                        {item.flagged && !item.flags.injectionAttempt ? (
                          <Badge variant="danger">Flagged</Badge>
                        ) : null}
                        {item.reviewed ? <Badge variant="success">Reviewed</Badge> : null}
                        {typeof item.rating === 'number' ? (
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                            <Star className="h-3.5 w-3.5 text-[var(--status-warning)]" />
                            {item.rating}/5
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right align-top tabular-nums text-[var(--text-secondary)]">
                      {item.messageCount}
                    </td>

                    <td className="px-3 py-3 align-top">
                      <Badge variant={item.status === 'active' ? 'success' : 'neutral'}>
                        {item.status}
                      </Badge>
                    </td>

                    <td className="px-3 py-3 align-top text-xs tabular-nums text-[var(--text-muted)]">
                      <div>{formatShortDate(item.lastMessageAt)}</div>
                      <div className="mt-0.5 opacity-80">
                        Started {formatShortDate(item.startedAt)}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pagination.totalPages > 1 ? (
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          total={data.pagination.total}
          onPageChange={setPage}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void runBulkAction('delete')}
        isLoading={bulkBusy}
        title="Delete selected conversations?"
        description={`This permanently removes ${selectedIds.length} conversation(s) and all their messages. This action is audit-logged and cannot be undone.`}
        confirmLabel="Delete permanently"
      />
    </div>
  );
}
