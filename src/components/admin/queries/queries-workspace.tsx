'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Filter, RefreshCw } from 'lucide-react';
import type { QueryBulkActionValue } from '@/constants/contact';
import { API_ROUTES } from '@/constants/routes';
import {
  Button,
  ConfirmDialog,
  ErrorBoundary,
  Modal,
  useToast,
} from '@/components/ui';
import { QueryConversationPane } from '@/components/admin/queries/query-conversation-pane';
import {
  QueryFilterSidebar,
  type QueryFiltersState,
} from '@/components/admin/queries/query-filter-sidebar';
import { QueryListPane } from '@/components/admin/queries/query-list-pane';
import { ReplyTemplateModal } from '@/components/admin/queries/reply-template-modal';
import { useApi, useDebounce } from '@/hooks';
import { http } from '@/lib/http';
import type {
  QueriesListResponseData,
  QueryBulkActionResult,
  QueryFolderCounts,
  QueryPatchInput,
  QueryRecord,
  QueryReplyResponseData,
  ReplyTemplateRecord,
} from '@/types/queries';

export interface QueriesWorkspaceProps {
  initialQueryId?: string;
}

const DEFAULT_FILTERS: QueryFiltersState = {
  bucket: 'all',
  search: '',
  subject: '',
  dateFrom: '',
  dateTo: '',
};

const EMPTY_COUNTS: QueryFolderCounts = {
  all: 0,
  new: 0,
  open: 0,
  replied: 0,
  spam: 0,
  archived: 0,
  starred: 0,
};

export function QueriesWorkspace({ initialQueryId }: QueriesWorkspaceProps) {
  const toast = useToast();
  const [filters, setFilters] = useState<QueryFiltersState>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(initialQueryId ?? null);
  const [activeQuery, setActiveQuery] = useState<QueryRecord | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mobileView, setMobileView] = useState<'list' | 'detail'>(
    initialQueryId ? 'detail' : 'list',
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const [isUpdating, setIsUpdating] = useState(false);
  const [isBulkWorking, setIsBulkWorking] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [retryingReplyId, setRetryingReplyId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<QueryRecord | null>(null);
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false);

  const debouncedSearch = useDebounce(filters.search, 280);

  const listQueryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('bucket', filters.bucket);
    params.set('page', String(page));
    params.set('limit', '25');
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (filters.subject) params.set('subject', filters.subject);
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.set('dateTo', filters.dateTo);
    return params.toString();
  }, [filters.bucket, filters.subject, filters.dateFrom, filters.dateTo, debouncedSearch, page]);

  const {
    data: listData,
    error: listError,
    isLoading: isListLoading,
    isValidating,
    mutate: mutateList,
  } = useApi<QueriesListResponseData>(`${API_ROUTES.ADMIN_QUERIES}?${listQueryString}`);

  const { data: templatesData, mutate: mutateTemplates } = useApi<ReplyTemplateRecord[]>(
    API_ROUTES.ADMIN_QUERY_TEMPLATES,
  );

  const items = useMemo(() => listData?.items ?? [], [listData?.items]);
  const counts = listData?.counts ?? EMPTY_COUNTS;
  const pagination = listData?.pagination ?? { page: 1, limit: 25, total: 0, totalPages: 1 };
  const templates = templatesData ?? [];

  // Load initial deep-linked query if present
  useEffect(() => {
    if (!initialQueryId) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await http.get<QueryRecord>(API_ROUTES.ADMIN_QUERY_ITEM(initialQueryId));
        if (!cancelled) {
          setActiveQuery(res.data);
          setSelectedId(res.data.id);
          setMobileView('detail');
        }
      } catch {
        // Handled silently if ID no longer exists
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialQueryId]);

  // Keep activeQuery synced when list refreshes
  useEffect(() => {
    if (!selectedId && items.length > 0 && !initialQueryId) {
      setSelectedId(items[0].id);
      setActiveQuery(items[0]);
      return;
    }
    if (selectedId) {
      const matched = items.find((item) => item.id === selectedId);
      if (matched) {
        setActiveQuery(matched);
      }
    }
  }, [items, selectedId, initialQueryId]);

  const handleFilterChange = useCallback((partial: Partial<QueryFiltersState>) => {
    setFilters((prev) => ({ ...prev, ...partial }));
    setPage(1);
    setSelectedIds([]);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
    setSelectedIds([]);
  }, []);

  const handleSelectQuery = useCallback(
    async (query: QueryRecord) => {
      setSelectedId(query.id);
      setActiveQuery(query);
      setMobileView('detail');

      // Auto-mark as read / open when opening an unread query
      if (query.status === 'new' || !query.readAt) {
        try {
          const res = await http.get<QueryRecord>(API_ROUTES.ADMIN_QUERY_ITEM(query.id));
          setActiveQuery(res.data);
          void mutateList();
        } catch {
          // Keep locally selected query visible even if mark-read fails
        }
      }
    },
    [mutateList],
  );

  const handlePatchQuery = useCallback(
    async (id: string, patch: QueryPatchInput) => {
      const prevList = listData;
      const prevActive = activeQuery;

      // Optimistic update for snappy star & status transitions with rollback on error
      if (listData) {
        void mutateList(
          {
            ...listData,
            items: listData.items.map((item) =>
              item.id === id ? { ...item, ...patch } : item,
            ),
          },
          false,
        );
      }
      if (activeQuery && activeQuery.id === id) {
        setActiveQuery({ ...activeQuery, ...patch });
      }

      setIsUpdating(true);
      try {
        const res = await http.patch<QueryRecord>(API_ROUTES.ADMIN_QUERY_ITEM(id), patch);
        setActiveQuery((curr) => (curr?.id === id ? res.data : curr));
        void mutateList();
        if (patch.blocked === true) {
          toast.info('Sender blocked', `${res.data.email} will be rejected by the contact form.`);
        } else if (patch.blocked === false) {
          toast.info('Sender unblocked', `${res.data.email} can submit inquiries again.`);
        } else if (patch.notes !== undefined) {
          toast.success('Internal note saved');
        }
      } catch (err) {
        if (prevList) void mutateList(prevList, false);
        setActiveQuery(prevActive);
        toast.error(
          'Update failed',
          err instanceof Error ? err.message : 'Changes were rolled back.',
        );
      } finally {
        setIsUpdating(false);
      }
    },
    [activeQuery, listData, mutateList, toast],
  );

  const handleDeleteQuery = useCallback(async () => {
    if (!deleteTarget) return;
    setIsUpdating(true);
    try {
      await http.delete(API_ROUTES.ADMIN_QUERY_ITEM(deleteTarget.id));
      toast.success('Query deleted');
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
        setActiveQuery(null);
        setMobileView('list');
      }
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      void mutateList();
    } catch (err) {
      toast.error(
        'Delete failed',
        err instanceof Error ? err.message : 'Unable to delete query.',
      );
    } finally {
      setIsUpdating(false);
    }
  }, [deleteTarget, mutateList, selectedId, toast]);

  const executeBulkAction = useCallback(
    async (action: QueryBulkActionValue) => {
      if (selectedIds.length === 0) return;
      setIsBulkWorking(true);
      try {
        const res = await http.post<QueryBulkActionResult>(API_ROUTES.ADMIN_QUERIES_BULK, {
          ids: selectedIds,
          action,
        });
        toast.success(
          'Bulk action completed',
          `Updated ${res.data.affectedCount} ${res.data.affectedCount === 1 ? 'query' : 'queries'}.`,
        );
        if (action === 'delete' && selectedId && selectedIds.includes(selectedId)) {
          setSelectedId(null);
          setActiveQuery(null);
          setMobileView('list');
        }
        setSelectedIds([]);
        setPendingBulkDelete(false);
        void mutateList();
      } catch (err) {
        toast.error(
          'Bulk action failed',
          err instanceof Error ? err.message : 'Unable to complete bulk update.',
        );
      } finally {
        setIsBulkWorking(false);
      }
    },
    [mutateList, selectedId, selectedIds, toast],
  );

  const handleBulkRequest = useCallback(
    (action: QueryBulkActionValue) => {
      if (action === 'delete') {
        setPendingBulkDelete(true);
        return;
      }
      void executeBulkAction(action);
    },
    [executeBulkAction],
  );

  const handleReplySent = useCallback(
    (result: QueryReplyResponseData) => {
      setActiveQuery(result.query);
      void mutateList();
    },
    [mutateList],
  );

  const handleRetryReply = useCallback(
    async (queryId: string, replyId: string) => {
      setRetryingReplyId(replyId);
      try {
        const res = await http.post<QueryReplyResponseData>(
          API_ROUTES.ADMIN_QUERY_REPLY(queryId),
          { retryReplyId: replyId },
        );
        setActiveQuery(res.data.query);
        void mutateList();
        if (res.data.sent) {
          toast.success('Retry succeeded', 'Reply delivered successfully.');
        } else {
          toast.error('Retry failed', res.data.reply.error || 'SMTP delivery failed.');
        }
      } catch (err) {
        toast.error(
          'Retry failed',
          err instanceof Error ? err.message : 'Unable to retry delivery.',
        );
      } finally {
        setRetryingReplyId(null);
      }
    },
    [mutateList, toast],
  );

  const handleExportCsv = useCallback(async () => {
    setIsExporting(true);
    try {
      const response = await fetch(`${API_ROUTES.ADMIN_QUERIES_EXPORT}?${listQueryString}`, {
        credentials: 'same-origin',
      });
      if (!response.ok) {
        throw new Error(`Export failed (${response.status})`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `abhishek-garg-queries-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success('CSV exported', 'Filtered queries downloaded safely.');
    } catch (err) {
      toast.error(
        'Export failed',
        err instanceof Error ? err.message : 'Could not download CSV.',
      );
    } finally {
      setIsExporting(false);
    }
  }, [listQueryString, toast]);

  return (
    <ErrorBoundary fallbackTitle="Queries inbox encountered an error">
      <div className="space-y-4">
        {/* Compact workspace header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Queries Inbox
            </h1>
            <p className="text-xs text-[var(--text-muted)] tabular-numerals">
              {counts.new} unread · {counts.open} open · {counts.replied} replied · {counts.all}{' '}
              total
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setMobileFiltersOpen(true)}
              leftIcon={<Filter className="h-3.5 w-3.5" />}
              className="lg:hidden"
            >
              Folders &amp; Filters
            </Button>
            <Button
              variant="secondary"
              size="sm"
              isLoading={isValidating}
              onClick={() => void mutateList()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>

        {/* 3-pane desktop / single-column mobile email client */}
        <div className="grid min-h-[720px] grid-cols-1 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:grid-cols-[240px_340px_1fr] xl:grid-cols-[250px_370px_1fr]">
          {/* Left filter sidebar (desktop) */}
          <QueryFilterSidebar
            filters={filters}
            counts={counts}
            onChange={handleFilterChange}
            onReset={handleResetFilters}
            onExportCsv={() => void handleExportCsv()}
            onOpenTemplates={() => setTemplatesOpen(true)}
            isExporting={isExporting}
            className="hidden lg:flex"
          />

          {/* Middle list pane */}
          <QueryListPane
            items={items}
            selectedId={selectedId}
            selectedIds={selectedIds}
            isLoading={isListLoading}
            errorMessage={listError?.message ?? null}
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            isBulkWorking={isBulkWorking}
            onSelectQuery={(q) => void handleSelectQuery(q)}
            onToggleCheck={(id) =>
              setSelectedIds((prev) =>
                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
              )
            }
            onToggleAllVisible={() => {
              const visibleIds = items.map((i) => i.id);
              const allSelected =
                visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
              setSelectedIds(allSelected ? [] : visibleIds);
            }}
            onToggleStar={(q) => void handlePatchQuery(q.id, { starred: !q.starred })}
            onBulkAction={handleBulkRequest}
            onPageChange={setPage}
            onRetry={() => void mutateList()}
            onResetFilters={handleResetFilters}
            className={mobileView === 'detail' ? 'hidden lg:flex' : 'flex'}
          />

          {/* Right conversation + composer pane */}
          <QueryConversationPane
            query={activeQuery}
            templates={templates}
            isUpdating={isUpdating}
            retryingReplyId={retryingReplyId}
            onBackMobile={() => setMobileView('list')}
            onPatch={handlePatchQuery}
            onDeleteRequest={setDeleteTarget}
            onReplySent={handleReplySent}
            onRetryReply={(qId, rId) => void handleRetryReply(qId, rId)}
            onOpenTemplates={() => setTemplatesOpen(true)}
            className={mobileView === 'list' ? 'hidden lg:flex' : 'flex'}
          />
        </div>
      </div>

      {/* Mobile folders & filters dialog */}
      <Modal
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Folders & Filters"
        size="sm"
      >
        <QueryFilterSidebar
          filters={filters}
          counts={counts}
          onChange={(next) => {
            handleFilterChange(next);
            if (next.bucket) setMobileFiltersOpen(false);
          }}
          onReset={() => {
            handleResetFilters();
            setMobileFiltersOpen(false);
          }}
          onExportCsv={() => void handleExportCsv()}
          onOpenTemplates={() => {
            setMobileFiltersOpen(false);
            setTemplatesOpen(true);
          }}
          isExporting={isExporting}
          className="border-r-0"
        />
      </Modal>

      {/* Reply template manager modal */}
      <ReplyTemplateModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        templates={templates}
        onRefresh={() => void mutateTemplates()}
      />

      {/* Single query delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteQuery}
        isLoading={isUpdating}
        title="Delete this query?"
        description={`Permanently delete the conversation from ${deleteTarget?.name ?? ''} (${deleteTarget?.email ?? ''}). This action cannot be undone.`}
        confirmLabel="Delete Query"
      />

      {/* Bulk delete confirmation */}
      <ConfirmDialog
        open={pendingBulkDelete}
        onClose={() => setPendingBulkDelete(false)}
        onConfirm={() => executeBulkAction('delete')}
        isLoading={isBulkWorking}
        title={`Delete ${selectedIds.length} selected queries?`}
        description="Selected conversations and their reply threads will be permanently removed."
        confirmLabel="Delete Selected"
      />
    </ErrorBoundary>
  );
}
