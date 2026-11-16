'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  List,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Button,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui';
import {
  CALENDAR_EVENT_TYPE_META,
  PUBLIC_SAFE_CALENDAR_TYPES,
  type CalendarEventType,
  type PublicSafeCalendarEventType,
} from '@/constants/calendar';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';
import type {
  CalendarEventDto,
  CalendarEventsResponse,
  CalendarSummaryResponse,
} from '@/types/calendar';
import {
  CALENDAR_COLOR_CLASSES,
  CALENDAR_ICON_MAP,
  WEEKDAY_SHORT_LABELS,
  formatReadableDateKey,
  getMonthGridDays,
  groupEventsByDateKey,
  parseDateKeyParts,
  shiftAnchorDate,
} from '@/components/admin/calendar/calendar-ui-helpers';
import { CalendarYearHeatmap } from '@/components/admin/calendar/calendar-year-heatmap';

type PublicViewMode = 'month' | 'timeline' | 'heatmap';

export interface PublicActivityCalendarProps {
  initialYear: number;
  initialEvents: CalendarEventsResponse;
  initialSummary: CalendarSummaryResponse;
  allowedTypes: PublicSafeCalendarEventType[];
  todayDate: string;
  compact?: boolean;
}

export function PublicActivitySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading public activity calendar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-10 w-64" />
      </div>
      <Skeleton className="h-44 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function PublicActivityCalendar({
  initialYear,
  initialEvents,
  initialSummary,
  allowedTypes,
  todayDate,
  compact = false,
}: PublicActivityCalendarProps) {
  const reducedMotion = usePrefersReducedMotion();

  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [view, setView] = useState<PublicViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<string>(todayDate);
  const [selectedType, setSelectedType] = useState<PublicSafeCalendarEventType | 'all'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDto | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  // Mobile default: Timeline / Agenda list under 768px
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setView('timeline');
    }
  }, []);

  // Debounce visitor search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Keep anchorDate synchronized when year changes
  useEffect(() => {
    const parts = parseDateKeyParts(anchorDate);
    if (parts.year !== selectedYear) {
      setAnchorDate(
        selectedYear === parseDateKeyParts(todayDate).year
          ? todayDate
          : `${selectedYear}-01-15`,
      );
    }
  }, [selectedYear, anchorDate, todayDate]);

  const yearFrom = `${selectedYear}-01-01`;
  const yearTo = `${selectedYear}-12-31`;

  const isInitialQuery =
    selectedYear === initialYear && selectedType === 'all' && debouncedQuery === '';

  const eventsUrl = useMemo(() => {
    if (isInitialQuery) return null;
    const params = new URLSearchParams({ from: yearFrom, to: yearTo });
    if (selectedType !== 'all') params.set('types', selectedType);
    if (debouncedQuery) params.set('q', debouncedQuery);
    return `${API_ROUTES.PUBLIC_CALENDAR}?${params.toString()}`;
  }, [isInitialQuery, yearFrom, yearTo, selectedType, debouncedQuery]);

  const summaryUrl = useMemo(() => {
    if (isInitialQuery) return null;
    const params = new URLSearchParams({ from: yearFrom, to: yearTo });
    if (selectedType !== 'all') params.set('types', selectedType);
    if (debouncedQuery) params.set('q', debouncedQuery);
    return `${API_ROUTES.PUBLIC_CALENDAR_SUMMARY}?${params.toString()}`;
  }, [isInitialQuery, yearFrom, yearTo, selectedType, debouncedQuery]);

  const eventsApi = useApi<CalendarEventsResponse>(eventsUrl);
  const summaryApi = useApi<CalendarSummaryResponse>(summaryUrl);

  const activeEventsData = isInitialQuery ? initialEvents : (eventsApi.data ?? initialEvents);
  const activeSummaryData = isInitialQuery ? initialSummary : (summaryApi.data ?? initialSummary);
  const events = activeEventsData.events;

  const yearOptions = useMemo(() => {
    const currentYear = parseDateKeyParts(todayDate).year;
    const years: number[] = [];
    for (let y = currentYear; y >= currentYear - 4; y -= 1) {
      years.push(y);
    }
    return years;
  }, [todayDate]);

  const visibleTypes = useMemo(() => {
    const base = allowedTypes.length > 0 ? allowedTypes : [...PUBLIC_SAFE_CALENDAR_TYPES];
    return base;
  }, [allowedTypes]);

  const monthGrid = useMemo(() => getMonthGridDays(anchorDate), [anchorDate]);
  const eventsByDay = useMemo(
    () => groupEventsByDateKey(events, monthGrid.gridStart, monthGrid.gridEnd),
    [events, monthGrid.gridStart, monthGrid.gridEnd],
  );

  const monthHeading = useMemo(() => {
    const { year, month } = parseDateKeyParts(anchorDate);
    const dt = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }, [anchorDate]);

  const dayEventsForModal = useMemo(() => {
    if (!selectedDayKey) return [];
    return events.filter((ev) => {
      const end = ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
      return ev.date <= selectedDayKey && end >= selectedDayKey;
    });
  }, [events, selectedDayKey]);

  const sortedTimeline = useMemo(() => {
    const list = [...events].sort((a, b) =>
      b.date !== a.date ? b.date.localeCompare(a.date) : a.title.localeCompare(b.title),
    );
    return compact ? list.slice(0, 12) : list;
  }, [events, compact]);

  const renderEventLinkCta = (ev: CalendarEventDto) => {
    if (ev.type === 'linkedin_post' && ev.externalUrl) {
      return (
        <a
          href={ev.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14] hover:brightness-105"
        >
          <span>View on LinkedIn</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      );
    }

    if (ev.externalUrl) {
      return (
        <a
          href={ev.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14] hover:brightness-105"
        >
          <span>Open Reference</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      );
    }

    if (ev.url && ev.url.startsWith('/')) {
      const label =
        ev.type === 'project'
          ? 'View Case Study'
          : ev.type === 'article'
            ? 'Read Article'
            : ev.type === 'achievement' || ev.type === 'certification'
              ? 'View in Portfolio'
              : 'Explore Section';
      return (
        <Link
          href={ev.url}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] accent-gradient-bg px-4 py-2 text-xs font-semibold text-[#050a14] hover:brightness-105"
        >
          <span>{label}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      );
    }

    return null;
  };

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.25 }}
      className="space-y-5"
    >
      {/* Controls Bar: Search, Year Selector, View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search posts, projects, talks..."
              aria-label="Search public activity"
              className="pl-9 pr-8"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select
            aria-label="Select activity year"
            value={String(selectedYear)}
            onChange={(e) => setSelectedYear(Number.parseInt(e.target.value, 10))}
            className="w-auto min-w-[100px] tabular-nums"
            options={yearOptions.map((y) => ({ label: String(y), value: String(y) }))}
          />
        </div>

        <div
          role="tablist"
          aria-label="Public activity view"
          className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === 'month'}
            onClick={() => setView('month')}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
              view === 'month'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-teal)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Month</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'heatmap'}
            onClick={() => setView('heatmap')}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
              view === 'heatmap'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-teal)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Year</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'timeline'}
            onClick={() => setView('timeline')}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
              view === 'timeline'
                ? 'bg-[var(--bg-surface)] text-[var(--accent-teal)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Timeline</span>
          </button>
        </div>
      </div>

      {/* Type filter buttons */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter public activity by category">
        <button
          type="button"
          onClick={() => setSelectedType('all')}
          aria-pressed={selectedType === 'all'}
          className={cn(
            'min-h-9 whitespace-nowrap rounded-[var(--radius-sm)] border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
            selectedType === 'all'
              ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          All ({events.length})
        </button>

        {visibleTypes.map((type) => {
          const meta = CALENDAR_EVENT_TYPE_META[type];
          const Icon = CALENDAR_ICON_MAP[meta.iconKey];
          const color = CALENDAR_COLOR_CLASSES[meta.colorKey];
          const count = activeEventsData.countsByType[type as CalendarEventType] ?? 0;
          const active = selectedType === type;

          return (
            <button
              key={type}
              type="button"
              onClick={() => setSelectedType(active ? 'all' : type)}
              aria-pressed={active}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                active
                  ? color.chip
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5 shrink-0', color.text)} aria-hidden="true" />
              <span>{meta.shortLabel}</span>
              <span className="tabular-nums opacity-75">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Always show Year Heatmap when in heatmap view, or compact strip above Month/Timeline on desktop */}
      {(view === 'heatmap' || !compact) && (
        <CalendarYearHeatmap
          year={selectedYear}
          days={activeSummaryData.days}
          totalEvents={activeSummaryData.totalEvents}
          activeDays={activeSummaryData.activeDays}
          selectedDate={selectedDayKey}
          onSelectDay={(dateKey) => setSelectedDayKey(dateKey)}
        />
      )}

      {/* Month View */}
      {view === 'month' && (
        <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[var(--text-primary)]">{monthHeading}</h3>
            <div className="inline-flex items-center gap-1">
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setAnchorDate(todayDate)}
              >
                Today
              </Button>
              <button
                type="button"
                onClick={() => setAnchorDate((prev) => shiftAnchorDate('month', prev, -1))}
                aria-label="Previous month"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorDate((prev) => shiftAnchorDate('month', prev, 1))}
                aria-label="Next month"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {WEEKDAY_SHORT_LABELS.map((d) => (
              <div key={d} className="py-1.5">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label={`Public activity for ${monthHeading}`}>
            {monthGrid.days.map((cell) => {
              const dayItems = eventsByDay.get(cell.dateKey) ?? [];
              const isToday = cell.dateKey === todayDate;
              const hasActivity = dayItems.length > 0;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    if (dayItems.length === 1) {
                      setSelectedEvent(dayItems[0]);
                    } else if (dayItems.length > 1) {
                      setSelectedDayKey(cell.dateKey);
                    }
                  }}
                  disabled={!hasActivity}
                  aria-label={`${formatReadableDateKey(cell.dateKey)}: ${dayItems.length} public items`}
                  className={cn(
                    'flex min-h-[72px] flex-col justify-between rounded-[var(--radius-md)] border p-2 text-left transition-colors',
                    cell.inMonth
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40'
                      : 'border-transparent bg-transparent opacity-40',
                    hasActivity &&
                      'cursor-pointer border-[var(--border-accent)]/50 bg-[var(--accent-soft)]/60 hover:border-[var(--border-accent)]',
                    !hasActivity && 'cursor-default',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-semibold tabular-nums',
                        isToday
                          ? 'accent-gradient-bg text-[#050a14]'
                          : 'text-[var(--text-primary)]',
                      )}
                    >
                      {cell.dayNumber}
                    </span>
                    {hasActivity && (
                      <span className="text-[10px] font-semibold tabular-nums text-[var(--accent-teal)]">
                        {dayItems.length}
                      </span>
                    )}
                  </div>

                  {hasActivity && (
                    <div className="space-y-0.5">
                      <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                        {dayItems[0].title}
                      </p>
                      <div className="flex items-center gap-1">
                        {dayItems.slice(0, 4).map((ev) => (
                          <span
                            key={ev.id}
                            className={cn(
                              'h-1.5 w-1.5 rounded-full',
                              CALENDAR_COLOR_CLASSES[ev.colorKey].dot,
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Timeline / Agenda View (also shown under Heatmap when user chooses heatmap) */}
      {(view === 'timeline' || view === 'heatmap') && (
        <div className="space-y-2.5">
          {sortedTimeline.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title={`No public activity recorded for ${selectedYear}`}
              description="Try another year or clear your active filter to explore shipped work and writing."
            />
          ) : (
            sortedTimeline.map((ev) => {
              const Icon = CALENDAR_ICON_MAP[ev.iconKey];
              const meta = CALENDAR_EVENT_TYPE_META[ev.type];
              const color = CALENDAR_COLOR_CLASSES[ev.colorKey];

              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEvent(ev)}
                  className="group flex w-full flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--border-accent)] sm:flex-row sm:items-center cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <Icon className={cn('h-3.5 w-3.5 shrink-0', color.text)} aria-hidden="true" />
                      <span className="font-semibold text-[var(--text-secondary)]">
                        {meta.shortLabel}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">{formatReadableDateKey(ev.date)}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-teal)]">
                      {ev.title}
                    </h4>
                    {ev.subtitle && (
                      <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {ev.subtitle}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent-teal)]">
                    <span>Details</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {compact && (
        <div className="flex justify-end">
          <Link
            href={PUBLIC_ROUTES.ACTIVITY}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--accent-teal)] hover:underline"
          >
            <span>Explore full Activity archive</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Single Event Detail Modal */}
      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        size="md"
        title={selectedEvent?.title}
        description={
          selectedEvent
            ? `${CALENDAR_EVENT_TYPE_META[selectedEvent.type].label} · ${formatReadableDateKey(selectedEvent.date)}`
            : undefined
        }
      >
        {selectedEvent && (
          <div className="space-y-4">
            {selectedEvent.subtitle && (
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {selectedEvent.subtitle}
              </p>
            )}
            {selectedEvent.description && (
              <p className="text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                {selectedEvent.description}
              </p>
            )}
            {selectedEvent.tags.length > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                {selectedEvent.tags.map((t) => `#${t}`).join(' · ')}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                {formatReadableDateKey(selectedEvent.date, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              {renderEventLinkCta(selectedEvent)}
            </div>
          </div>
        )}
      </Modal>

      {/* Multi-Event Day Detail Modal */}
      <Modal
        open={Boolean(selectedDayKey)}
        onClose={() => setSelectedDayKey(null)}
        size="md"
        title={
          selectedDayKey
            ? formatReadableDateKey(selectedDayKey, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })
            : undefined
        }
        description={`${dayEventsForModal.length} public ${dayEventsForModal.length === 1 ? 'item' : 'items'}`}
      >
        {dayEventsForModal.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No public activity logged on this date.</p>
        ) : (
          <div className="space-y-2.5">
            {dayEventsForModal.map((ev) => {
              const Icon = CALENDAR_ICON_MAP[ev.iconKey];
              const meta = CALENDAR_EVENT_TYPE_META[ev.type];
              const color = CALENDAR_COLOR_CLASSES[ev.colorKey];
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setSelectedDayKey(null);
                    setSelectedEvent(ev);
                  }}
                  className="flex w-full items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-left hover:border-[var(--border-accent)] cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Icon className={cn('h-3.5 w-3.5 shrink-0', color.text)} aria-hidden="true" />
                      <span>{meta.shortLabel}</span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{ev.title}</p>
                    {ev.subtitle && (
                      <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {ev.subtitle}
                      </p>
                    )}
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
                </button>
              );
            })}
          </div>
        )}
      </Modal>
    </motion.div>
  );
}
