'use client';

import {
  Archive,
  Ban,
  CheckSquare,
  Inbox,
  MailCheck,
  ShieldAlert,
  Square,
  Star,
  Trash2,
} from 'lucide-react';
import type { QueryBulkActionValue } from '@/constants/contact';
import { Button, EmptyState, ErrorState, Pagination, Skeleton } from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { QueryRecord } from '@/types/queries';

export interface QueryListPaneProps {
  items: QueryRecord[];
  selectedId: string | null;
  selectedIds: string[];
  isLoading: boolean;
  errorMessage: string | null;
  page: number;
  totalPages: number;
  total: number;
  isBulkWorking: boolean;
  onSelectQuery: (query: QueryRecord) => void;
  onToggleCheck: (id: string) => void;
  onToggleAllVisible: () => void;
  onToggleStar: (query: QueryRecord) => void;
  onBulkAction: (action: QueryBulkActionValue) => void;
  onPageChange: (nextPage: number) => void;
  onRetry: () => void;
  onResetFilters: () => void;
  className?: string;
}

export function QueryListPane({
  items,
  selectedId,
  selectedIds,
  isLoading,
  errorMessage,
  page,
  totalPages,
  total,
  isBulkWorking,
  onSelectQuery,
  onToggleCheck,
  onToggleAllVisible,
  onToggleStar,
  onBulkAction,
  onPageChange,
  onRetry,
  onResetFilters,
  className,
}: QueryListPaneProps) {
  const allVisibleSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id));

  return (
    <section
      aria-label="Queries list"
      className={cn(
        'flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]',
        className,
      )}
    >
      {/* Top list header / bulk action toolbar */}
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAllVisible}
            aria-label={allVisibleSelected ? 'Deselect all visible queries' : 'Select all visible queries'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {allVisibleSelected ? (
              <CheckSquare className="h-4 w-4 text-[var(--accent-teal)]" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>
          <span className="text-xs font-medium text-[var(--text-secondary)] tabular-numerals">
            {selectedIds.length > 0 ? `${selectedIds.length} selected` : `${total} queries`}
          </span>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Bulk actions">
            <Button
              variant="ghost"
              size="xs"
              disabled={isBulkWorking}
              onClick={() => onBulkAction('open')}
              title="Mark as open"
              aria-label="Mark selected as open"
            >
              <MailCheck className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isBulkWorking}
              onClick={() => onBulkAction('star')}
              title="Star selected"
              aria-label="Star selected"
            >
              <Star className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isBulkWorking}
              onClick={() => onBulkAction('archived')}
              title="Archive selected"
              aria-label="Archive selected"
            >
              <Archive className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isBulkWorking}
              onClick={() => onBulkAction('spam')}
              title="Mark as spam"
              aria-label="Mark selected as spam"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isBulkWorking}
              onClick={() => onBulkAction('block')}
              title="Block senders"
              aria-label="Block selected senders"
            >
              <Ban className="h-3.5 w-3.5 text-[var(--status-warning)]" />
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={isBulkWorking}
              onClick={() => onBulkAction('delete')}
              title="Delete selected"
              aria-label="Delete selected queries"
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
            </Button>
          </div>
        )}
      </div>

      {/* Scrollable list body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
        {isLoading ? (
          <div className="space-y-1 p-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-2 py-3">
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-12" />
                </div>
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        ) : errorMessage ? (
          <ErrorState
            title="Could not load queries"
            message={errorMessage}
            onRetry={onRetry}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title="No matching queries"
            description="No inquiries match the current folder or search filters."
            action={
              <Button variant="secondary" size="sm" onClick={onResetFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          items.map((query) => {
            const isSelected = selectedId === query.id;
            const isChecked = selectedIds.includes(query.id);
            const isUnread = query.status === 'new' && !query.readAt;

            return (
              <div
                key={query.id}
                className={cn(
                  'group relative flex items-start gap-2.5 px-3 py-3 transition-colors',
                  isSelected
                    ? 'bg-[var(--accent-soft)]/70'
                    : 'hover:bg-[var(--bg-elevated)]/70',
                )}
              >
                <div className="flex flex-col items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCheck(query.id);
                    }}
                    aria-label={`Select query from ${query.name}`}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {isChecked ? (
                      <CheckSquare className="h-4 w-4 text-[var(--accent-teal)]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleStar(query);
                    }}
                    aria-label={query.starred ? 'Unstar query' : 'Star query'}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--status-warning)] cursor-pointer"
                  >
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        query.starred && 'fill-[var(--status-warning)] text-[var(--status-warning)]',
                      )}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectQuery(query)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isUnread && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-teal)]"
                          title="Unread"
                        />
                      )}
                      <span
                        className={cn(
                          'truncate text-xs',
                          isUnread
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-secondary)]',
                        )}
                      >
                        {query.name}
                      </span>
                    </div>
                    <time
                      dateTime={query.createdAt}
                      className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-numerals"
                    >
                      {formatRelativeTime(query.createdAt)}
                    </time>
                  </div>

                  <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                    <span
                      className={cn(
                        'truncate',
                        isUnread
                          ? 'font-medium text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]',
                      )}
                    >
                      {query.subject}
                    </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="shrink-0 text-[11px] capitalize text-[var(--text-muted)]">
                      {query.status}
                    </span>
                    {query.replies.length > 0 && (
                      <>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span className="shrink-0 text-[11px] text-[var(--accent-teal)] tabular-numerals">
                          {query.replies.length} {query.replies.length === 1 ? 'reply' : 'replies'}
                        </span>
                      </>
                    )}
                    {query.blocked && (
                      <>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span className="shrink-0 text-[11px] text-[var(--status-danger)]">
                          Blocked
                        </span>
                      </>
                    )}
                  </div>

                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {query.message}
                  </p>
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-[var(--border-subtle)]">
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          onPageChange={onPageChange}
        />
      </div>
    </section>
  );
}
