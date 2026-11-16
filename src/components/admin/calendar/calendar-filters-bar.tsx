'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkPlus,
  Filter,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import {
  CALENDAR_EVENT_STATUSES,
  CALENDAR_EVENT_TYPE_META,
  CALENDAR_EVENT_TYPES,
  type CalendarEventType,
  type CalendarFilterVisibility,
} from '@/constants/calendar';
import { cn } from '@/lib/utils';
import type { CalendarEventDto, CalendarPresetRecord } from '@/types/calendar';
import {
  CALENDAR_COLOR_CLASSES,
  CALENDAR_ICON_MAP,
  formatReadableDateKey,
  getHighlightSegments,
  getStatusLabel,
} from './calendar-ui-helpers';

export interface CalendarFiltersState {
  types: CalendarEventType[];
  statuses: string[];
  sources: string[];
  tags: string[];
  visibility: CalendarFilterVisibility;
  onlyAttention: boolean;
  q: string;
}

export interface CalendarFiltersBarProps {
  filters: CalendarFiltersState;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onChangeFilters: (next: CalendarFiltersState) => void;
  onResetFilters: () => void;
  countsByType: Partial<Record<CalendarEventType, number>>;
  availableTags: string[];
  availableSources: string[];
  presets: CalendarPresetRecord[];
  onApplyPreset: (preset: CalendarPresetRecord) => void;
  onSavePreset: (name: string) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  searchMatches: CalendarEventDto[];
  onJumpToEvent: (event: CalendarEventDto) => void;
}

export function CalendarFiltersBar({
  filters,
  searchInput,
  onSearchInputChange,
  onChangeFilters,
  onResetFilters,
  countsByType,
  availableTags,
  availableSources,
  presets,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  searchMatches,
  onJumpToEvent,
}: CalendarFiltersBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [showPresetForm, setShowPresetForm] = useState(false);

  const activeFilterCount =
    filters.types.length +
    filters.statuses.length +
    filters.sources.length +
    filters.tags.length +
    (filters.visibility !== 'all' ? 1 : 0) +
    (filters.onlyAttention ? 1 : 0) +
    (filters.q.trim() ? 1 : 0);

  const toggleType = (type: CalendarEventType) => {
    const exists = filters.types.includes(type);
    const nextTypes = exists
      ? filters.types.filter((t) => t !== type)
      : [...filters.types, type];
    onChangeFilters({ ...filters, types: nextTypes });
  };

  const handleSavePreset = async () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    setSavingPreset(true);
    try {
      await onSavePreset(trimmed);
      setPresetName('');
      setShowPresetForm(false);
    } finally {
      setSavingPreset(false);
    }
  };

  return (
    <section
      aria-label="Calendar filters and legend"
      className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      {/* Row 1: Search, quick attention toggle, visibility, expand filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            placeholder="Search events, titles, tags, sources..."
            aria-label="Search calendar events"
            className="pl-9 pr-8"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => onSearchInputChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            onChangeFilters({ ...filters, onlyAttention: !filters.onlyAttention })
          }
          aria-pressed={filters.onlyAttention}
          className={cn(
            'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border px-3 py-2 text-xs font-medium transition-colors cursor-pointer',
            filters.onlyAttention
              ? 'border-[var(--status-danger)]/50 bg-[var(--status-danger-bg)] text-[var(--status-danger)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Only Needs Attention</span>
        </button>

        <Select
          aria-label="Visibility filter"
          value={filters.visibility}
          onChange={(e) =>
            onChangeFilters({
              ...filters,
              visibility: e.target.value as CalendarFilterVisibility,
            })
          }
          className="w-auto min-w-[138px]"
          options={[
            { label: 'All visibility', value: 'all' },
            { label: 'Public only', value: 'public' },
            { label: 'Private only', value: 'private' },
          ]}
        />

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          leftIcon={<Filter className="h-3.5 w-3.5" />}
        >
          <span>More Filters</span>
          {activeFilterCount > 0 && (
            <span className="ml-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--accent-teal)]">
              {activeFilterCount}
            </span>
          )}
        </Button>

        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Reset
          </Button>
        )}
      </div>

      {/* Live search jump-to-date results */}
      {filters.q.trim().length > 0 && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-accent)]/40 bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              Search matches ({searchMatches.length})
            </span>
            <span className="text-[var(--text-muted)]">Click a match to jump to its date</span>
          </div>
          {searchMatches.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              No events match &ldquo;{filters.q}&rdquo; in the current date window.
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {searchMatches.slice(0, 6).map((ev) => {
                const segments = getHighlightSegments(ev.title, filters.q);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onJumpToEvent(ev)}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-left text-xs hover:border-[var(--border-accent)] cursor-pointer"
                  >
                    <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">
                      {segments.map((seg, i) =>
                        seg.match ? (
                          <mark
                            key={i}
                            className="rounded bg-amber-500/30 px-0.5 text-[var(--text-primary)]"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={i}>{seg.text}</span>
                        ),
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums text-[11px] text-[var(--accent-teal)]">
                      {formatReadableDateKey(ev.date, { month: 'short', day: 'numeric' })}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Row 2: Interactive type legend counters */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by event type">
        {CALENDAR_EVENT_TYPES.map((type) => {
          const meta = CALENDAR_EVENT_TYPE_META[type];
          const Icon = CALENDAR_ICON_MAP[meta.iconKey];
          const color = CALENDAR_COLOR_CLASSES[meta.colorKey];
          const count = countsByType[type] ?? 0;
          const isSelected = filters.types.includes(type);
          const isDimmed = filters.types.length > 0 && !isSelected;

          return (
            <button
              key={type}
              type="button"
              onClick={() => toggleType(type)}
              aria-pressed={isSelected}
              title={meta.description}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                isSelected
                  ? color.chip
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                isDimmed && 'opacity-50',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5 shrink-0', color.text)} aria-hidden="true" />
              <span>{meta.shortLabel}</span>
              <span className="tabular-nums text-[11px] opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Expandable Row 3: Status, Source, Tag, Saved Presets */}
      {expanded && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Status
              </label>
              <Select
                aria-label="Filter by status"
                value={filters.statuses[0] ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    statuses: e.target.value ? [e.target.value] : [],
                  })
                }
                options={[
                  { label: 'All statuses', value: '' },
                  ...CALENDAR_EVENT_STATUSES.map((s) => ({
                    label: getStatusLabel(s),
                    value: s,
                  })),
                ]}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Source Model
              </label>
              <Select
                aria-label="Filter by source"
                value={filters.sources[0] ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    sources: e.target.value ? [e.target.value] : [],
                  })
                }
                options={[
                  { label: 'All sources', value: '' },
                  ...availableSources.map((src) => ({ label: src, value: src })),
                ]}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Tag
              </label>
              <Select
                aria-label="Filter by tag"
                value={filters.tags[0] ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    tags: e.target.value ? [e.target.value] : [],
                  })
                }
                options={[
                  { label: 'All tags', value: '' },
                  ...availableTags.map((tag) => ({ label: `#${tag}`, value: tag })),
                ]}
              />
            </div>
          </div>

          {/* Saved Filter Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                Presets:
              </span>
              {presets.map((preset) => {
                const isCustom = !preset.id.startsWith('preset_');
                return (
                  <div
                    key={preset.id}
                    className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  >
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-teal)] cursor-pointer"
                    >
                      {preset.name}
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => void onDeletePreset(preset.id)}
                        aria-label={`Delete preset ${preset.name}`}
                        className="border-l border-[var(--border-subtle)] px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {showPresetForm ? (
              <div className="flex items-center gap-1.5">
                <Input
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="min-h-8 w-40 py-1 text-xs"
                  aria-label="New preset name"
                />
                <Button
                  size="xs"
                  isLoading={savingPreset}
                  disabled={!presetName.trim()}
                  onClick={() => void handleSavePreset()}
                >
                  Save
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setShowPresetForm(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => setShowPresetForm(true)}
                leftIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
              >
                Save Current View
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
