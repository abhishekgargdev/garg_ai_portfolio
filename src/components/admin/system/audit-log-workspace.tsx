'use client';

import { useState } from 'react';
import { Clock, Eye, Search, ShieldAlert } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Pagination,
  SectionHeader,
  Select,
} from '@/components/ui';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import type { AuditLogListItemDto } from '@/types/system';
import { AuditLogSkeleton } from './system-skeletons';

interface AuditListResponse {
  items: AuditLogListItemDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  retentionDays: number;
  availableActions: string[];
  availableEntities: string[];
}

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export function AuditLogWorkspace() {
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [selectedEntry, setSelectedEntry] = useState<AuditLogListItemDto | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: '25' });
  if (actionFilter) params.set('action', actionFilter);
  if (entityFilter) params.set('entity', entityFilter);
  if (outcomeFilter) params.set('outcome', outcomeFilter);
  if (search.trim()) params.set('search', search.trim());
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const url = `${API_ROUTES.ADMIN_AUDIT}?${params.toString()}`;
  const { data, error, isLoading, mutate } = useApi<AuditListResponse>(url);

  if (isLoading && !data) return <AuditLogSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Audit Log"
        description={error?.message ?? 'Check connection and retry.'}
        onRetry={() => void mutate()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Security &amp; Compliance"
          title="Audit Log"
          subtitle="Immutable admin action log tracking actor, entity, hashed IP, outcome, and field-level before/after diffs."
        />
        <Badge variant="accent">
          <Clock className="h-3.5 w-3.5" /> {data.retentionDays}-Day Automatic TTL Retention
        </Badge>
      </div>

      <Card className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search actor, reason, entity..."
            className="pl-9"
          />
        </div>

        <Select
          aria-label="Filter by action"
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
          options={[
            { label: 'All actions', value: '' },
            ...data.availableActions.map((a) => ({ label: a, value: a })),
          ]}
        />

        <Select
          aria-label="Filter by entity"
          value={entityFilter}
          onChange={(e) => {
            setPage(1);
            setEntityFilter(e.target.value);
          }}
          options={[
            { label: 'All entities', value: '' },
            ...data.availableEntities.map((en) => ({ label: en, value: en })),
          ]}
        />

        <Select
          aria-label="Filter by outcome"
          value={outcomeFilter}
          onChange={(e) => {
            setPage(1);
            setOutcomeFilter(e.target.value);
          }}
          options={[
            { label: 'All outcomes', value: '' },
            { label: 'Success', value: 'success' },
            { label: 'Failure', value: 'failure' },
          ]}
        />

        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
          />
          <Input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
          />
        </div>
      </Card>

      <Card padding="none">
        {data.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="No audit events found"
              description="Admin changes, logins, backups, and security updates appear here automatically."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="px-4 py-3 font-medium">Time</th>
                    <th className="px-3 py-3 font-medium">Who</th>
                    <th className="px-3 py-3 font-medium">Action</th>
                    <th className="px-3 py-3 font-medium">Entity</th>
                    <th className="px-3 py-3 font-medium">Outcome</th>
                    <th className="px-3 py-3 font-medium">IP Hash</th>
                    <th className="px-4 py-3 font-medium text-right">Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.items.map((row) => (
                    <tr key={row.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="px-4 py-3 text-[var(--text-muted)] tabular-numerals whitespace-nowrap">
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-3 font-medium text-[var(--text-primary)]">
                        {row.actorEmail}
                      </td>
                      <td className="px-3 py-3">
                        <span className="font-mono text-[var(--accent-solid)]">{row.action}</span>
                        {row.reason && (
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] line-clamp-1">
                            {row.reason}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-[var(--text-secondary)]">
                        {row.entity}
                        {row.entityId ? `:${row.entityId}` : ''}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={row.outcome === 'success' ? 'success' : 'danger'}>
                          {row.outcome}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                        {row.ipHash.slice(0, 12)}…
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => setSelectedEntry(row)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {row.diffs.length > 0 ? `Diff (${row.diffs.length})` : 'Inspect'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-[var(--border-subtle)] px-2 py-1">
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                total={data.total}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </Card>

      <Modal
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        size="xl"
        title={selectedEntry ? `Audit Diff — ${selectedEntry.action}` : 'Audit Diff'}
        description={
          selectedEntry
            ? `${selectedEntry.actorEmail} · ${new Date(selectedEntry.createdAt).toLocaleString()} · IP Hash ${selectedEntry.ipHash.slice(0, 16)}`
            : undefined
        }
      >
        {selectedEntry && (
          <div className="space-y-4">
            {selectedEntry.reason && (
              <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Reason:</strong> {selectedEntry.reason}
              </p>
            )}

            {selectedEntry.diffs.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Field-Level Changes ({selectedEntry.diffs.length})
                </p>
                <div className="space-y-2">
                  {selectedEntry.diffs.map((diff) => (
                    <div
                      key={diff.field}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {diff.field}
                        </span>
                        <Badge
                          variant={
                            diff.changeType === 'added'
                              ? 'success'
                              : diff.changeType === 'removed'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {diff.changeType}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        <div className="rounded bg-[var(--status-danger-bg)]/60 p-2">
                          <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--status-danger)]">
                            Before
                          </p>
                          <pre className="overflow-x-auto font-mono text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap">
                            {formatDiffValue(diff.before)}
                          </pre>
                        </div>
                        <div className="rounded bg-[var(--status-success-bg)]/60 p-2">
                          <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--status-success)]">
                            After
                          </p>
                          <pre className="overflow-x-auto font-mono text-[11px] text-[var(--text-primary)] whitespace-pre-wrap">
                            {formatDiffValue(diff.after)}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--text-muted)]">Before Snapshot</p>
                  <pre className="max-h-64 overflow-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[11px]">
                    {selectedEntry.before ? JSON.stringify(selectedEntry.before, null, 2) : 'null'}
                  </pre>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--text-muted)]">After Snapshot</p>
                  <pre className="max-h-64 overflow-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[11px]">
                    {selectedEntry.after ? JSON.stringify(selectedEntry.after, null, 2) : 'null'}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
