'use client';

import { useEffect, useState } from 'react';
import { Bookmark, Filter, RotateCcw, Search, Trash2 } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';

export interface ChatFilterState {
  search: string;
  dateFrom: string;
  dateTo: string;
  hasQuery: 'all' | 'true' | 'false';
  unanswered: 'all' | 'true' | 'false';
  flagged: 'all' | 'true' | 'false';
  status: 'all' | 'active' | 'closed';
  rating: string;
  country: string;
  device: 'all' | 'desktop' | 'mobile' | 'tablet';
  pageUrl: string;
  sortBy: 'lastMessageAt' | 'startedAt' | 'messageCount' | 'rating';
  sortOrder: 'desc' | 'asc';
}

export const DEFAULT_CHAT_FILTERS: ChatFilterState = {
  search: '',
  dateFrom: '',
  dateTo: '',
  hasQuery: 'all',
  unanswered: 'all',
  flagged: 'all',
  status: 'all',
  rating: '',
  country: '',
  device: 'all',
  pageUrl: '',
  sortBy: 'lastMessageAt',
  sortOrder: 'desc',
};

interface SavedFilterPreset {
  id: string;
  name: string;
  filters: ChatFilterState;
}

const SAVED_FILTERS_KEY = 'ag_admin_chat_saved_filters_v1';

export interface ChatFiltersBarProps {
  filters: ChatFilterState;
  countries: string[];
  pages: string[];
  onChange: (next: ChatFilterState) => void;
  onReset: () => void;
}

export function ChatFiltersBar({
  filters,
  countries,
  pages,
  onChange,
  onReset,
}: ChatFiltersBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState<SavedFilterPreset[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(SAVED_FILTERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedFilterPreset[];
        if (Array.isArray(parsed)) setPresets(parsed);
      }
    } catch {
      // Ignore malformed local storage
    }
  }, []);

  const persistPresets = (next: SavedFilterPreset[]) => {
    setPresets(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SAVED_FILTERS_KEY, JSON.stringify(next));
    }
  };

  const saveCurrentPreset = () => {
    const clean = presetName.trim();
    if (!clean) return;
    const next: SavedFilterPreset[] = [
      { id: `preset_${Date.now()}`, name: clean.slice(0, 40), filters: { ...filters } },
      ...presets.filter((p) => p.name.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 8);
    persistPresets(next);
    setPresetName('');
  };

  const update = <K extends keyof ChatFilterState>(key: K, value: ChatFilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    filters.hasQuery !== 'all' ||
    filters.unanswered !== 'all' ||
    filters.flagged !== 'all' ||
    filters.status !== 'all' ||
    Boolean(filters.rating) ||
    Boolean(filters.country) ||
    filters.device !== 'all' ||
    Boolean(filters.pageUrl);

  return (
    <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            value={filters.search}
            onChange={(e) => update('search', e.target.value)}
            placeholder="Search message text, visitor ID, summary, or tags..."
            aria-label="Search conversations"
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Sort conversations"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(e) => {
              const [sortBy, sortOrder] = e.target.value.split(':') as [
                ChatFilterState['sortBy'],
                ChatFilterState['sortOrder'],
              ];
              onChange({ ...filters, sortBy, sortOrder });
            }}
            className="w-48"
            options={[
              { value: 'lastMessageAt:desc', label: 'Recent activity' },
              { value: 'startedAt:desc', label: 'Newest started' },
              { value: 'messageCount:desc', label: 'Most messages' },
              { value: 'rating:desc', label: 'Highest rating' },
              { value: 'rating:asc', label: 'Lowest rating' },
            ]}
          />

          <Button
            type="button"
            variant={expanded ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            leftIcon={<Filter className="h-4 w-4" />}
          >
            Filters
          </Button>

          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              leftIcon={<RotateCcw className="h-4 w-4" />}
            >
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      {/* Saved filter presets */}
      {presets.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-medium text-[var(--text-muted)]">Saved views:</span>
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs"
            >
              <button
                type="button"
                onClick={() => onChange({ ...preset.filters })}
                className="min-h-8 px-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {preset.name}
              </button>
              <button
                type="button"
                aria-label={`Delete saved filter ${preset.name}`}
                onClick={() => persistPresets(presets.filter((p) => p.id !== preset.id))}
                className="inline-flex h-8 w-7 items-center justify-center border-l border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {expanded ? (
        <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">From date</label>
              <Input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => update('dateFrom', e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">To date</label>
              <Input
                type="date"
                value={filters.dateTo}
                onChange={(e) => update('dateTo', e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Status</label>
              <Select
                value={filters.status}
                onChange={(e) => update('status', e.target.value as ChatFilterState['status'])}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'closed', label: 'Closed' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Query Sent</label>
              <Select
                value={filters.hasQuery}
                onChange={(e) => update('hasQuery', e.target.value as ChatFilterState['hasQuery'])}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'true', label: 'Has linked query' },
                  { value: 'false', label: 'No query sent' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Unanswered</label>
              <Select
                value={filters.unanswered}
                onChange={(e) =>
                  update('unanswered', e.target.value as ChatFilterState['unanswered'])
                }
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'true', label: 'Unanswered only' },
                  { value: 'false', label: 'Answered only' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Flagged</label>
              <Select
                value={filters.flagged}
                onChange={(e) => update('flagged', e.target.value as ChatFilterState['flagged'])}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'true', label: 'Flagged / Injection' },
                  { value: 'false', label: 'Not flagged' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Rating</label>
              <Select
                value={filters.rating}
                onChange={(e) => update('rating', e.target.value)}
                options={[
                  { value: '', label: 'Any rating' },
                  { value: '5', label: '5 stars' },
                  { value: '4', label: '4 stars' },
                  { value: '3', label: '3 stars' },
                  { value: '2', label: '2 stars' },
                  { value: '1', label: '1 star' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Device</label>
              <Select
                value={filters.device}
                onChange={(e) => update('device', e.target.value as ChatFilterState['device'])}
                options={[
                  { value: 'all', label: 'All devices' },
                  { value: 'desktop', label: 'Desktop' },
                  { value: 'mobile', label: 'Mobile' },
                  { value: 'tablet', label: 'Tablet' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Country</label>
              <Select
                value={filters.country}
                onChange={(e) => update('country', e.target.value)}
                options={[
                  { value: '', label: 'All countries' },
                  ...countries.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Page URL</label>
              <Select
                value={filters.pageUrl}
                onChange={(e) => update('pageUrl', e.target.value)}
                options={[
                  { value: '', label: 'All pages' },
                  ...pages.map((p) => ({ value: p, label: p })),
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Name this filter view..."
              className="max-w-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!presetName.trim()}
              onClick={saveCurrentPreset}
              leftIcon={<Bookmark className="h-4 w-4" />}
            >
              Save filter view
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
