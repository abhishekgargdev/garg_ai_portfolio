'use client';

import { useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CELEBRATION_CATEGORIES,
  CELEBRATION_CATEGORY_LABELS,
  CELEBRATION_KIND_LABELS,
  CELEBRATION_KINDS,
  CELEBRATION_OCCURRENCE_STATUS_LABELS,
  CELEBRATION_OCCURRENCE_STATUSES,
} from '@/constants/celebrations';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { Button } from '@/components/ui/button';
import type {
  CelebrationDayRecord,
  CelebrationListItem,
  CelebrationOccurrenceRecord,
} from '@/types/celebrations';
import { CelebrationDetailDrawer } from './celebration-detail-drawer';
import { CelebrationFormModal } from './celebration-form-modal';

interface CelebrationsApiResponse {
  success: boolean;
  data: {
    items: CelebrationListItem[];
    summary: {
      total: number;
      active: number;
      fixed: number;
      computed: number;
      variable: number;
      verified: number;
      needsReview: number;
      unverified: number;
    };
    year: number;
  };
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to load celebrations');
  return res.json() as Promise<CelebrationsApiResponse>;
};

const MONTH_NAMES = [
  'All months',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function StatusPill({ status }: { status: CelebrationOccurrenceRecord['status'] }) {
  const cls: Record<CelebrationOccurrenceRecord['status'], string> = {
    verified: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    computed: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    manual_override: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    needs_review: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    unverified: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${cls[status]}`}
    >
      {status === 'verified' || status === 'computed' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : status === 'manual_override' ? (
        <Lock className="h-3 w-3" />
      ) : status === 'needs_review' ? (
        <AlertTriangle className="h-3 w-3" />
      ) : (
        <Clock className="h-3 w-3" />
      )}
      {CELEBRATION_OCCURRENCE_STATUS_LABELS[status]}
    </span>
  );
}

export function CelebrationsWorkspace({ initialKey }: { initialKey?: string }) {
  const [kind, setKind] = useState('all');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [month, setMonth] = useState(0);
  const [activeFilter, setActiveFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(initialKey ?? null);
  const [modalMode, setModalMode] = useState<'closed' | 'manual' | 'ai' | 'import'>('closed');
  const [editingDay, setEditingDay] = useState<CelebrationDayRecord | null>(null);
  const [toast, setToast] = useState<{ msg: string; variant: 'success' | 'error' | 'info' } | null>(
    null,
  );
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);

  const queryUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (kind !== 'all') params.set('kind', kind);
    if (category !== 'all') params.set('category', category);
    if (status !== 'all') params.set('status', status);
    if (month > 0) params.set('month', String(month));
    if (activeFilter !== 'all') params.set('active', activeFilter);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return qs ? `${API_ROUTES.ADMIN_CELEBRATIONS}?${qs}` : API_ROUTES.ADMIN_CELEBRATIONS;
  }, [kind, category, status, month, activeFilter, search]);

  const { data, isLoading, mutate } = useSWR<CelebrationsApiResponse>(queryUrl, fetcher, {
    revalidateOnFocus: false,
  });

  const showToast = useCallback((msg: string, variant: 'success' | 'error' | 'info' = 'info') => {
    setToast({ msg, variant });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const items = data?.data.items ?? [];
  const summary = data?.data.summary;
  const selectedItem = items.find((i) => i.day.key === selectedKey) ?? null;

  const handleQuickVerify = async (key: string, year?: number) => {
    setVerifyingKey(key);
    try {
      const res = await fetch(API_ROUTES.ADMIN_CELEBRATION_VERIFY(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: year ?? new Date().getFullYear(), force: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Verification failed');
      }
      showToast(
        `${json.data.title} (${json.data.year}): ${json.data.status} → ${json.data.resolvedDate}`,
        json.data.status === 'needs_review' ? 'info' : 'success',
      );
      await mutate();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed', 'error');
    } finally {
      setVerifyingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href={ADMIN_ROUTES.CALENDAR}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Activity Calendar
            </Link>
            <span>/</span>
            <span className="text-foreground">Celebration Date Engine</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
            Celebrations &amp; Festival Verification
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Deterministic fixed/computed rules plus grounded web verification for lunar &amp; solar
            festivals feeding LinkedIn Scheduler and Activity Calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingDay(null);
              setModalMode('import');
            }}
          >
            <Upload className="mr-1.5 h-4 w-4" />
            JSON Import
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingDay(null);
              setModalMode('ai');
            }}
          >
            <Sparkles className="mr-1.5 h-4 w-4" />
            AI Suggest
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingDay(null);
              setModalMode('manual');
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Celebration
          </Button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            toast.variant === 'error'
              ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
              : toast.variant === 'success'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Active / Total</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {summary.active} <span className="text-sm font-normal text-muted-foreground">/ {summary.total}</span>
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Fixed</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{summary.fixed}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Computed</p>
            <p className="mt-1 text-xl font-semibold text-sky-400">{summary.computed}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Variable (Lunar/Solar)</p>
            <p className="mt-1 text-xl font-semibold text-amber-400">{summary.variable}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Verified / Ready</p>
            <p className="mt-1 text-xl font-semibold text-emerald-400">{summary.verified}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Needs Review</p>
            <p className="mt-1 text-xl font-semibold text-rose-400">{summary.needsReview}</p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-2.5 rounded-xl border border-border bg-card p-3.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Holi, Diwali, Programmers' Day..."
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground"
          />
        </div>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">All types</option>
          {CELEBRATION_KINDS.map((k) => (
            <option key={k} value={k}>
              {CELEBRATION_KIND_LABELS[k]}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          {CELEBRATION_OCCURRENCE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {CELEBRATION_OCCURRENCE_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">All categories</option>
          {CELEBRATION_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CELEBRATION_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm text-foreground"
          >
            {MONTH_NAMES.map((label, idx) => (
              <option key={label} value={idx}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
            className="w-28 rounded-lg border border-border bg-background px-2.5 py-2 text-sm text-foreground"
          >
            <option value="all">All</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Celebration</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Next Date</th>
                <th className="px-4 py-3">Verification</th>
                <th className="px-4 py-3">Sources</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={6} className="px-4 py-4">
                      <div className="h-5 animate-pulse rounded bg-muted/60" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    No celebrations match the selected filters.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const occ = item.nextOccurrence;
                  const occStatus = occ?.status ?? 'unverified';
                  return (
                    <tr
                      key={item.day.key}
                      onClick={() => setSelectedKey(item.day.key)}
                      className="cursor-pointer transition hover:bg-muted/35"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">{item.day.title}</span>
                          {!item.day.active && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                              Inactive
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                          {CELEBRATION_CATEGORY_LABELS[item.day.category]}
                          {occ?.observanceDates.length
                            ? ` · Includes ${occ.observanceDates.map((o) => `${o.label} (${o.date})`).join(', ')}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          {CELEBRATION_KIND_LABELS[item.day.kind]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-foreground">
                        {occ ? (
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                            {occ.date}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Unresolved</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusPill status={occStatus} />
                      </td>
                      <td className="px-4 py-3.5 text-xs text-muted-foreground">
                        {occ?.sources.length
                          ? `${occ.sources.length} domain(s)`
                          : item.day.kind === 'variable'
                            ? 'Pending web check'
                            : 'Rule engine'}
                      </td>
                      <td
                        className="px-4 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickVerify(item.day.key, occ?.year)}
                            disabled={verifyingKey === item.day.key}
                          >
                            <RefreshCw
                              className={`mr-1 h-3 w-3 ${
                                verifyingKey === item.day.key ? 'animate-spin' : ''
                              }`}
                            />
                            Verify
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedKey(item.day.key)}
                          >
                            Details
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Drawer */}
      <CelebrationDetailDrawer
        item={selectedItem}
        onClose={() => setSelectedKey(null)}
        onRefresh={() => void mutate()}
        onEdit={(it) => {
          setEditingDay(it.day);
          setModalMode('manual');
        }}
        onToast={showToast}
      />

      {/* Create / Edit / Import / AI Modal */}
      {modalMode !== 'closed' && (
        <CelebrationFormModal
          initial={editingDay}
          initialTab={modalMode}
          onClose={() => {
            setModalMode('closed');
            setEditingDay(null);
          }}
          onSaved={() => void mutate()}
          onToast={showToast}
        />
      )}
    </div>
  );
}
