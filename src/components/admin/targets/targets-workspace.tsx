'use client';

import Link from 'next/link';
import { useState, type DragEvent } from 'react';
import {
  Building2,
  FileJson,
  Kanban,
  Plus,
  Search,
  Share2,
  Table2,
  Target,
  Users,
} from 'lucide-react';
import {
  TARGET_COMPANY_STATUSES,
  TARGET_PRIORITIES,
  type TargetCompanyStatus,
  type TargetPriority,
} from '@/constants/linkedin';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  Select,
  useToast,
} from '@/components/ui';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { TargetRecord } from '@/types/linkedin';
import { TargetDetailDrawer } from './target-detail-drawer';
import { TargetFormModal } from './target-form-modal';
import { TargetJsonImportModal } from './target-json-import-modal';
import { TargetsSkeleton } from './targets-skeleton';

const STATUS_META: Record<TargetCompanyStatus, { label: string; accent: string }> = {
  watching: { label: 'Watching', accent: 'border-sky-500/40 text-sky-300' },
  applied: { label: 'Applied', accent: 'border-amber-500/40 text-amber-300' },
  interviewing: { label: 'Interviewing', accent: 'border-teal-500/40 text-teal-300' },
  referred: { label: 'Referred', accent: 'border-emerald-500/40 text-emerald-300' },
};

const PRIORITY_BADGE: Record<TargetPriority, string> = {
  high: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  low: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

export function TargetsWorkspace() {
  const toast = useToast();
  const targetsApi = useApi<{ items: TargetRecord[] }>(API_ROUTES.ADMIN_TARGETS);

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TargetPriority>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TargetRecord | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TargetCompanyStatus | null>(null);

  if (targetsApi.isLoading) {
    return <TargetsSkeleton />;
  }

  if (targetsApi.error) {
    return (
      <ErrorState
        title="Could not load target companies"
        message={targetsApi.error.message}
        onRetry={() => {
          void targetsApi.mutate();
        }}
      />
    );
  }

  const allTargets = targetsApi.data?.items ?? [];
  const filtered = allTargets.filter((item) => {
    if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${item.company} ${item.rolesOfInterest.join(' ')} ${item.techStack.join(' ')} ${item.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleMoveStatus = async (targetId: string, nextStatus: TargetCompanyStatus) => {
    const existing = allTargets.find((t) => t.id === targetId);
    if (!existing || existing.status === nextStatus) return;

    const prevData = targetsApi.data;
    const optimistic = allTargets.map((t) =>
      t.id === targetId ? { ...t, status: nextStatus } : t,
    );
    await targetsApi.mutate({ items: optimistic }, false);
    try {
      await http.patch(API_ROUTES.ADMIN_TARGET_ITEM(targetId), { status: nextStatus });
      toast.success(`Moved ${existing.company} → ${STATUS_META[nextStatus].label}`);
      await targetsApi.mutate();
    } catch (err) {
      await targetsApi.mutate(prevData, false);
      toast.error(err instanceof Error ? err.message : 'Unable to move company');
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>, col: TargetCompanyStatus) => {
    e.preventDefault();
    setDragOverCol(null);
    const id = e.dataTransfer.getData('text/plain') || draggedId;
    setDraggedId(null);
    if (id) {
      await handleMoveStatus(id, col);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] accent-gradient-bg text-[#050a14]">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Target Companies Pipeline
              </h1>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Track target engineering teams, fetch hiring/product news, generate value-first
                LinkedIn posts & &lt;300-char connection notes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={ADMIN_ROUTES.LINKEDIN}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
            >
              <Share2 className="h-4 w-4 text-[var(--accent-teal)]" />
              <span>LinkedIn Studio</span>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setImportModalOpen(true)}
              leftIcon={<FileJson className="h-4 w-4 text-[var(--accent-teal)]" />}
            >
              Import JSON
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingTarget(null);
                setModalOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Target Company
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, role, tech..."
                className="pl-8"
              />
            </div>
            <div className="w-40">
              <Select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'all' | TargetPriority)}
              >
                <option value="all">All priorities</option>
                {TARGET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    Priority: {p}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="inline-flex self-start rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-xs font-medium cursor-pointer',
                viewMode === 'kanban'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-xs font-medium cursor-pointer',
                viewMode === 'table'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No target companies match"
          description="Add a target company to monitor its engineering blog, news, contacts, and tailored LinkedIn content ideas."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setImportModalOpen(true)}
                leftIcon={<FileJson className="h-4 w-4 text-[var(--accent-teal)]" />}
              >
                Import JSON
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingTarget(null);
                  setModalOpen(true);
                }}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add Target Company
              </Button>
            </div>
          }
        />
      ) : viewMode === 'kanban' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TARGET_COMPANY_STATUSES.map((colStatus) => {
            const colItems = filtered.filter((item) => item.status === colStatus);
            const meta = STATUS_META[colStatus];
            return (
              <div
                key={colStatus}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(colStatus);
                }}
                onDragLeave={() => setDragOverCol((prev) => (prev === colStatus ? null : prev))}
                onDrop={(e) => handleDrop(e, colStatus)}
                className={cn(
                  'flex min-h-[340px] flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 transition-colors',
                  dragOverCol === colStatus &&
                    'border-[var(--border-accent)] bg-[var(--accent-soft)]/30',
                )}
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <span
                    className={cn(
                      'rounded-[var(--radius-sm)] border px-2 py-0.5 text-xs font-semibold',
                      meta.accent,
                    )}
                  >
                    {meta.label}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">{colItems.length}</span>
                </div>

                <div className="space-y-2.5">
                  {colItems.map((item) => (
                    <article
                      key={item.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedId(item.id);
                        e.dataTransfer.setData('text/plain', item.id);
                      }}
                      onClick={() => setSelectedTargetId(item.id)}
                      className="cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 transition-colors hover:border-[var(--border-accent)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.company}
                        </h3>
                        <span
                          className={cn(
                            'shrink-0 rounded-[var(--radius-sm)] border px-1.5 py-0.5 text-[10px] font-semibold uppercase',
                            PRIORITY_BADGE[item.priority],
                          )}
                        >
                          {item.priority}
                        </span>
                      </div>

                      {item.rolesOfInterest.length > 0 && (
                        <p className="mt-1.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
                          {item.rolesOfInterest.join(' · ')}
                        </p>
                      )}

                      {item.techStack.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.techStack.slice(0, 4).map((tech) => (
                            <span
                              key={tech}
                              className="rounded-[var(--radius-sm)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {item.contacts.length} contact{item.contacts.length === 1 ? '' : 's'}
                        </span>
                        <span>
                          {item.lastNewsFetchedAt
                            ? `News ${new Date(item.lastNewsFetchedAt).toLocaleDateString()}`
                            : 'No news yet'}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Stack</th>
                <th className="px-4 py-3">Contacts</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => setSelectedTargetId(item.id)}
                  className="cursor-pointer hover:bg-[var(--bg-elevated)]/60"
                >
                  <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                    {item.company}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-medium',
                        STATUS_META[item.status].accent,
                      )}
                    >
                      {STATUS_META[item.status].label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-medium uppercase',
                        PRIORITY_BADGE[item.priority],
                      )}
                    >
                      {item.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">
                    {item.rolesOfInterest.slice(0, 2).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-muted)]">
                    {item.techStack.slice(0, 3).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">
                    {item.contacts.length}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTargetId(item.id);
                      }}
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TargetFormModal
        open={modalOpen}
        initialTarget={editingTarget}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          void targetsApi.mutate();
        }}
      />

      <TargetJsonImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={() => {
          void targetsApi.mutate();
        }}
      />

      <TargetDetailDrawer
        targetId={selectedTargetId}
        onClose={() => setSelectedTargetId(null)}
        onEdit={(target) => {
          setEditingTarget(target);
          setModalOpen(true);
        }}
        onChanged={() => {
          void targetsApi.mutate();
        }}
      />
    </div>
  );
}
