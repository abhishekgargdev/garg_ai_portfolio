'use client';

import {
  Archive,
  Download,
  FileText,
  Inbox,
  MailOpen,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  CONTACT_SUBJECTS,
  type ContactSubjectValue,
  type QueryFilterBucket,
} from '@/constants/contact';
import { Button, Input, Select } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { QueryFolderCounts } from '@/types/queries';

export interface QueryFiltersState {
  bucket: QueryFilterBucket;
  search: string;
  subject: ContactSubjectValue | '';
  dateFrom: string;
  dateTo: string;
}

export interface QueryFilterSidebarProps {
  filters: QueryFiltersState;
  counts: QueryFolderCounts;
  onChange: (next: Partial<QueryFiltersState>) => void;
  onReset: () => void;
  onExportCsv: () => void;
  onOpenTemplates: () => void;
  isExporting: boolean;
  className?: string;
}

const FOLDER_ITEMS: Array<{
  id: QueryFilterBucket;
  label: string;
  icon: typeof Inbox;
}> = [
  { id: 'all', label: 'All Queries', icon: Inbox },
  { id: 'new', label: 'New', icon: Sparkles },
  { id: 'open', label: 'Open', icon: MailOpen },
  { id: 'replied', label: 'Replied', icon: Send },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'spam', label: 'Spam', icon: ShieldAlert },
  { id: 'archived', label: 'Archived', icon: Archive },
];

export function QueryFilterSidebar({
  filters,
  counts,
  onChange,
  onReset,
  onExportCsv,
  onOpenTemplates,
  isExporting,
  className,
}: QueryFilterSidebarProps) {
  const hasSecondaryFilters = Boolean(
    filters.search || filters.subject || filters.dateFrom || filters.dateTo,
  );

  return (
    <aside
      aria-label="Query folders and filters"
      className={cn(
        'flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]',
        className,
      )}
    >
      <div className="border-b border-[var(--border-subtle)] p-3.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Search sender, subject..."
            aria-label="Search queries by name, email, subject, or message"
            className="min-h-10 pl-9 text-xs"
          />
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-3" aria-label="Mailbox folders">
        <ul className="space-y-0.5">
          {FOLDER_ITEMS.map((folder) => {
            const Icon = folder.icon;
            const active = filters.bucket === folder.id;
            const count = counts[folder.id];
            return (
              <li key={folder.id}>
                <button
                  type="button"
                  onClick={() => onChange({ bucket: folder.id })}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-10 w-full items-center justify-between rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{folder.label}</span>
                  </span>
                  <span
                    className={cn(
                      'text-xs tabular-numerals',
                      active ? 'font-semibold text-[var(--accent-teal)]' : 'text-[var(--text-muted)]',
                    )}
                  >
                    {count}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)]">
              Filters
            </span>
            {hasSecondaryFilters && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-teal)] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="query-subject-filter"
              className="block text-[11px] font-medium text-[var(--text-muted)]"
            >
              Subject
            </label>
            <Select
              id="query-subject-filter"
              value={filters.subject}
              onChange={(e) =>
                onChange({ subject: e.target.value as ContactSubjectValue | '' })
              }
              className="min-h-9 text-xs"
            >
              <option value="">All subjects</option>
              {CONTACT_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <div className="space-y-1">
              <label
                htmlFor="query-date-from"
                className="block text-[11px] font-medium text-[var(--text-muted)]"
              >
                From date
              </label>
              <Input
                id="query-date-from"
                type="date"
                value={filters.dateFrom}
                onChange={(e) => onChange({ dateFrom: e.target.value })}
                className="min-h-9 px-2.5 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="query-date-to"
                className="block text-[11px] font-medium text-[var(--text-muted)]"
              >
                To date
              </label>
              <Input
                id="query-date-to"
                type="date"
                value={filters.dateTo}
                onChange={(e) => onChange({ dateTo: e.target.value })}
                className="min-h-9 px-2.5 text-xs"
              />
            </div>
          </div>
        </div>
      </nav>

      <div className="space-y-2 border-t border-[var(--border-subtle)] p-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenTemplates}
          leftIcon={<FileText className="h-3.5 w-3.5" />}
          className="w-full justify-start"
        >
          Reply Templates
        </Button>
        <Button
          variant="outline"
          size="sm"
          isLoading={isExporting}
          onClick={onExportCsv}
          leftIcon={<Download className="h-3.5 w-3.5" />}
          className="w-full justify-start"
        >
          Export CSV
        </Button>
      </div>
    </aside>
  );
}
