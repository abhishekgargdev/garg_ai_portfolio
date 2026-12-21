'use client';

import { useMemo, useState, type DragEvent } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FileJson,
  GripVertical,
  History,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { clearServiceWorkerCaches } from '@/hooks/use-service-worker';
import { formatShortDate } from '@/lib/utils';
import { useApi, useDebounce } from '@/hooks';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Switch,
  TableSkeleton,
  Tabs,
  useToast,
} from '@/components/ui';
import { SectionEditorDrawer } from '@/components/admin/section-manager/section-editor-drawer';
import { SectionImportModal } from '@/components/admin/section-manager/section-import-modal';
import { VersionHistoryDrawer } from '@/components/admin/section-manager/version-history-drawer';
import { getSectionConfig } from '@/sections/registry';
import type { SectionDocumentBase } from '@/types/section';

export interface SectionManagerProps {
  sectionKey: string;
}

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function SectionManager({ sectionKey }: SectionManagerProps) {
  const config = useMemo(() => getSectionConfig(sectionKey), [sectionKey]);
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published'>('all');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SectionDocumentBase | null>(null);
  const [historyItem, setHistoryItem] = useState<SectionDocumentBase | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const queryUrl = config
    ? `${API_ROUTES.ADMIN_SECTION(config.key)}?page=${page}&limit=20&status=${statusFilter}&search=${encodeURIComponent(
        debouncedSearch,
      )}`
    : null;

  const { data: items = [], meta, error, isLoading, mutate } = useApi<SectionDocumentBase[]>(
    queryUrl,
    { silentError: true },
  );

  if (!config) {
    return (
      <ErrorState
        title="Section not registered"
        description={`No section configuration exists for "${sectionKey}". Register it in src/sections/registry.ts.`}
      />
    );
  }

  const extraColumns = config.listColumns ?? [];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i._id));
    }
  };

  const handleToggleVisible = async (item: SectionDocumentBase, nextVisible: boolean) => {
    const optimistic = items.map((row) =>
      row._id === item._id ? { ...row, visible: nextVisible } : row,
    );

    await mutate({ data: optimistic, meta }, { revalidate: false });
    try {
      await apiClient.post(API_ROUTES.ADMIN_SECTION_PUBLISH(config.key, item._id), {
        action: 'toggle-visibility',
        visible: nextVisible,
      });
      await clearServiceWorkerCaches();
      toast({
        variant: 'success',
        title: nextVisible ? 'Visible on public site' : 'Hidden from public site',
        action: { label: 'View on site', href: config.publicPath ?? PUBLIC_ROUTES.HOME },
      });
    } catch (err) {
      await mutate();
      toast({
        variant: 'error',
        title: 'Visibility update failed',
        description: err instanceof Error ? err.message : 'Reverted change',
      });
    }
  };

  const handleDuplicate = async (item: SectionDocumentBase) => {
    setBusyAction(true);
    try {
      await apiClient.post(API_ROUTES.ADMIN_SECTION_DUPLICATE(config.key, item._id), {});
      toast({ variant: 'success', title: 'Duplicated as draft' });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Duplicate failed',
        description: err instanceof Error ? err.message : 'Unable to duplicate record',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDrop = async (targetId: string, e: DragEvent<HTMLTableRowElement>) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) return;

    const fromIdx = items.findIndex((i) => i._id === draggedId);
    const toIdx = items.findIndex((i) => i._id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const reordered = [...items];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setDraggedId(null);

    await mutate({ data: reordered, meta }, { revalidate: false });
    try {
      await apiClient.post(API_ROUTES.ADMIN_SECTION_REORDER(config.key), {
        orderedIds: reordered.map((r) => r._id),
      });
      toast({ variant: 'success', title: 'Order updated' });
    } catch (err) {
      await mutate();
      toast({
        variant: 'error',
        title: 'Reorder failed',
        description: err instanceof Error ? err.message : 'Order reverted',
      });
    }
  };

  const runBulkAction = async (
    action: 'publish' | 'draft' | 'show' | 'hide' | 'delete',
    ids: string[],
  ) => {
    setBusyAction(true);
    try {
      await apiClient.patch(API_ROUTES.ADMIN_SECTION(config.key), { ids, action });
      await clearServiceWorkerCaches();
      toast({
        variant: 'success',
        title: `Completed "${action}" on ${ids.length} item(s)`,
        action:
          action === 'publish'
            ? { label: 'View on site', href: config.publicPath ?? PUBLIC_ROUTES.HOME }
            : undefined,
      });
      setSelectedIds([]);
      setDeleteTarget(null);
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Bulk action failed',
        description: err instanceof Error ? err.message : 'Unable to apply action',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleExport = async () => {
    try {
      const res = await apiClient.get<SectionDocumentBase[]>(
        API_ROUTES.ADMIN_SECTION_EXPORT(config.key),
      );
      downloadJsonFile(`${config.key}-export.json`, res.data);
      toast({ variant: 'success', title: `Exported ${res.data.length} record(s)` });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export JSON',
      });
    }
  };

  const handleDownloadSample = async () => {
    try {
      const res = await apiClient.get<Record<string, unknown>[]>(
        API_ROUTES.ADMIN_SECTION_SAMPLE(config.key),
      );
      downloadJsonFile(`${config.key}-sample.json`, res.data);
      toast({ variant: 'success', title: 'Sample JSON downloaded' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Sample download failed',
        description: err instanceof Error ? err.message : 'Unable to fetch sample JSON',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">{config.label}</h1>
          <p className="max-w-2xl text-sm text-[var(--text-muted)]">{config.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadSample}
            leftIcon={<FileJson className="h-3.5 w-3.5" />}
          >
            Sample JSON
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setImportOpen(true)}
            leftIcon={<Upload className="h-3.5 w-3.5" />}
          >
            Import
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Export
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingItem(null);
              setDrawerOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            New {config.singularLabel}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-64">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${config.label.toLowerCase()}...`}
              leftAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <Tabs
            layoutGroupId={`filter-${config.key}`}
            activeTab={statusFilter}
            onChange={(val) => {
              setStatusFilter(val as 'all' | 'draft' | 'published');
              setPage(1);
            }}
            tabs={[
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'draft', label: 'Drafts' },
            ]}
          />
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 py-1.5">
            <span className="text-xs font-medium text-[var(--text-primary)] tabular-numerals">
              {selectedIds.length} selected
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={busyAction}
              onClick={() => runBulkAction('publish', selectedIds)}
            >
              Publish
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busyAction}
              onClick={() => runBulkAction('hide', selectedIds)}
            >
              Hide
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={busyAction}
              onClick={() =>
                setDeleteTarget({
                  ids: selectedIds,
                  label: `${selectedIds.length} selected item(s)`,
                })
              }
            >
              Delete
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} columns={5 + extraColumns.length} />
      ) : error ? (
        <ErrorState
          title={`Failed to load ${config.label}`}
          description={error.message}
          onRetry={() => mutate()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={`No ${config.label.toLowerCase()} yet`}
          description={`Create your first ${config.singularLabel.toLowerCase()} or import a JSON dataset to get started.`}
          action={
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setEditingItem(null);
                  setDrawerOpen(true);
                }}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Create {config.singularLabel}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                Import JSON
              </Button>
            </div>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-xs font-semibold text-[var(--text-muted)]">
                <th className="w-10 px-3 py-3" aria-label="Reorder" />
                <th className="w-10 px-2 py-3">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    aria-label="Toggle select all"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {selectedIds.length === items.length ? (
                      <CheckSquare className="h-4 w-4 text-[var(--accent-solid)]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3">Item</th>
                {extraColumns.map((col) => (
                  <th
                    key={col.key}
                    className={col.align === 'right' ? 'px-4 py-3 text-right' : 'px-4 py-3'}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Visible</th>
                <th className="px-4 py-3 text-right">Last updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {items.map((row) => {
                const isSelected = selectedIds.includes(row._id);
                const title = String(row[config.titleField] ?? `Untitled ${config.singularLabel}`);
                const subtitle = config.subtitleField ? String(row[config.subtitleField] ?? '') : '';

                return (
                  <tr
                    key={row._id}
                    draggable
                    onDragStart={() => setDraggedId(row._id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDrop(row._id, e)}
                    className="transition-colors hover:bg-[var(--bg-elevated)]/40"
                  >
                    <td className="cursor-grab px-3 py-3 text-[var(--text-muted)]">
                      <GripVertical className="h-4 w-4" />
                    </td>
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(row._id)}
                        aria-label={`Select ${title}`}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-[var(--accent-solid)]" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--text-primary)]">{title}</p>
                      {subtitle && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)]">
                          {subtitle}
                        </p>
                      )}
                    </td>
                    {extraColumns.map((col) => (
                      <td
                        key={col.key}
                        className={
                          col.align === 'right'
                            ? 'px-4 py-3 text-right text-xs text-[var(--text-secondary)] tabular-numerals'
                            : 'px-4 py-3 text-xs text-[var(--text-secondary)]'
                        }
                      >
                        {col.render ? col.render(row) : String(row[col.key] ?? '—')}
                      </td>
                    ))}
                    <td className="px-4 py-3">
                      <Badge variant={row.status === 'published' ? 'success' : 'warning'}>
                        {row.status === 'published' ? 'Published' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Switch
                        checked={row.visible}
                        onChange={(checked) => handleToggleVisible(row, checked)}
                        aria-label={`Toggle visibility for ${title}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[var(--text-muted)] tabular-numerals">
                      v{row.version} · {formatShortDate(row.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingItem(row);
                            setDrawerOpen(true);
                          }}
                          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyAction}
                          onClick={() => handleDuplicate(row)}
                          aria-label={`Duplicate ${title}`}
                          title="Duplicate item"
                        >
                          <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setHistoryItem(row)}
                          aria-label={`Version history for ${title}`}
                          title="Version history"
                        >
                          <History className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget({ ids: [row._id], label: title })}
                          aria-label={`Delete ${title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {meta?.pagination && (
        <Pagination
          page={meta.pagination.page}
          totalPages={meta.pagination.totalPages}
          total={meta.pagination.total}
          onPageChange={setPage}
        />
      )}

      <SectionEditorDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        config={config}
        item={editingItem}
        onSaved={() => mutate()}
      />

      {historyItem && (
        <VersionHistoryDrawer
          open={Boolean(historyItem)}
          onClose={() => setHistoryItem(null)}
          title={String(historyItem[config.titleField] ?? config.singularLabel)}
          currentVersion={historyItem.version}
          versions={historyItem.versions}
          onRestore={async (version) => {
            await apiClient.post(API_ROUTES.ADMIN_SECTION_PUBLISH(config.key, historyItem._id), {
              action: 'revert',
              version,
            });
            toast({ variant: 'success', title: `Restored v${version}` });
            await mutate();
          }}
        />
      )}

      <SectionImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        sectionKey={config.key}
        sectionLabel={config.label}
        onImported={() => mutate()}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        isLoading={busyAction}
        title="Delete record(s)"
        description={`Are you sure you want to permanently delete ${deleteTarget?.label ?? 'this item'}? This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTarget) {
            return runBulkAction('delete', deleteTarget.ids);
          }
        }}
      />
    </div>
  );
}
