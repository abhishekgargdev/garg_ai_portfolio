'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
  Settings,
} from 'lucide-react';
import { Button, ErrorState, SectionHeader, useToast } from '@/components/ui';
import {
  CALENDAR_DEFAULTS,
  CALENDAR_EVENT_TYPES,
  CALENDAR_FILTER_VISIBILITIES,
  CALENDAR_VIEWS,
  type CalendarEventType,
  type CalendarFilterVisibility,
  type CalendarViewMode,
  type CustomCalendarEventType,
} from '@/constants/calendar';
import { ADMIN_ROUTES, API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { getTodayInTimezone } from '@/lib/linkedin/timezone';
import { cn } from '@/lib/utils';
import type {
  CalendarEventDto,
  CalendarEventsResponse,
  CalendarPresetRecord,
  CalendarRescheduleResult,
  CalendarSettingsRecord,
  CalendarSummaryResponse,
} from '@/types/calendar';
import { CalendarAgendaList } from './calendar-agenda-list';
import { CalendarEventDrawer } from './calendar-event-drawer';
import { CalendarExportModal } from './calendar-export-modal';
import {
  CalendarFiltersBar,
  type CalendarFiltersState,
} from './calendar-filters-bar';
import { CalendarMonthGrid } from './calendar-month-grid';
import { CalendarViewSkeleton } from './calendar-skeletons';
import {
  formatViewHeading,
  getFetchRangeForView,
  parseDateKeyParts,
  shiftAnchorDate,
} from './calendar-ui-helpers';
import { CalendarDayView, CalendarWeekView } from './calendar-week-day-views';
import { CalendarYearHeatmap } from './calendar-year-heatmap';
import { CustomEventModal } from './custom-event-modal';
import { UpcomingAttentionStrip } from './upcoming-attention-strip';

const VIEW_LABELS: Record<CalendarViewMode, string> = {
  month: 'Month',
  week: 'Week',
  day: 'Day',
  agenda: 'Agenda',
  year: 'Year',
};

function parseCsvParam(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isValidDateKey(raw: string | null): raw is string {
  return Boolean(raw && /^\d{4}-\d{2}-\d{2}$/.test(raw));
}

export function AdminCalendarWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();

  const defaultToday = useMemo(
    () => getTodayInTimezone(new Date(), CALENDAR_DEFAULTS.TIMEZONE),
    [],
  );

  // Initialize from URL query parameters
  const initialViewParam = searchParams.get('view') as CalendarViewMode | null;
  const initialView: CalendarViewMode =
    initialViewParam && CALENDAR_VIEWS.includes(initialViewParam)
      ? initialViewParam
      : 'month';
  const initialDate = isValidDateKey(searchParams.get('date'))
    ? (searchParams.get('date') as string)
    : defaultToday;

  const [view, setView] = useState<CalendarViewMode>(initialView);
  const [anchorDate, setAnchorDate] = useState<string>(initialDate);
  const [filters, setFilters] = useState<CalendarFiltersState>(() => {
    const rawTypes = parseCsvParam(searchParams.get('types')).filter((t) =>
      (CALENDAR_EVENT_TYPES as readonly string[]).includes(t),
    ) as CalendarEventType[];
    const vis = searchParams.get('visibility') as CalendarFilterVisibility | null;
    return {
      types: rawTypes,
      statuses: parseCsvParam(searchParams.get('statuses')),
      sources: parseCsvParam(searchParams.get('sources')),
      tags: parseCsvParam(searchParams.get('tags')),
      visibility:
        vis && CALENDAR_FILTER_VISIBILITIES.includes(vis) ? vis : 'all',
      onlyAttention: searchParams.get('onlyAttention') === '1',
      q: searchParams.get('q') ?? '',
    };
  });
  const [searchInput, setSearchInput] = useState(filters.q);

  // Interactive modals / drawers
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDto | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customModalDate, setCustomModalDate] = useState(defaultToday);
  const [customModalType, setCustomModalType] = useState<CustomCalendarEventType>('custom');
  const [editingCustomEvent, setEditingCustomEvent] = useState<CalendarEventDto | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [generatingPost, setGeneratingPost] = useState(false);

  // Optimistic local overrides for drag-and-drop reschedule
  const [optimisticOverrides, setOptimisticOverrides] = useState<
    Record<string, { date: string; endDate: string | null }>
  >({});

  // Auto-switch to Agenda on narrow mobile screens (<768px) if no explicit view query param
  useEffect(() => {
    if (initialViewParam) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setView('agenda');
    }
  }, [initialViewParam]);

  // Debounce search input (280ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.q === searchInput ? prev : { ...prev, q: searchInput }));
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Persist view, date, and filters to URL
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('view', view);
    params.set('date', anchorDate);
    if (filters.types.length > 0) params.set('types', filters.types.join(','));
    if (filters.statuses.length > 0) params.set('statuses', filters.statuses.join(','));
    if (filters.sources.length > 0) params.set('sources', filters.sources.join(','));
    if (filters.tags.length > 0) params.set('tags', filters.tags.join(','));
    if (filters.visibility !== 'all') params.set('visibility', filters.visibility);
    if (filters.onlyAttention) params.set('onlyAttention', '1');
    if (filters.q.trim()) params.set('q', filters.q.trim());

    const nextQs = params.toString();
    const currentQs = searchParams.toString();
    if (nextQs !== currentQs) {
      router.replace(`${pathname}?${nextQs}`, { scroll: false });
    }
  }, [view, anchorDate, filters, pathname, router, searchParams]);

  // Compute buffered range for fetching
  const range = useMemo(() => getFetchRangeForView(view, anchorDate), [view, anchorDate]);
  const anchorYear = useMemo(() => parseDateKeyParts(anchorDate).year, [anchorDate]);

  // Build query strings
  const eventsQueryUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set('from', range.from);
    params.set('to', range.to);
    if (filters.types.length > 0) params.set('types', filters.types.join(','));
    if (filters.statuses.length > 0) params.set('statuses', filters.statuses.join(','));
    if (filters.sources.length > 0) params.set('sources', filters.sources.join(','));
    if (filters.tags.length > 0) params.set('tags', filters.tags.join(','));
    if (filters.visibility !== 'all') params.set('visibility', filters.visibility);
    if (filters.onlyAttention) params.set('onlyAttention', '1');
    if (filters.q.trim()) params.set('q', filters.q.trim());
    return `${API_ROUTES.ADMIN_CALENDAR}?${params.toString()}`;
  }, [range.from, range.to, filters]);

  const summaryQueryUrl = useMemo(() => {
    if (view !== 'year') return null;
    const params = new URLSearchParams();
    params.set('from', `${anchorYear}-01-01`);
    params.set('to', `${anchorYear}-12-31`);
    if (filters.types.length > 0) params.set('types', filters.types.join(','));
    if (filters.statuses.length > 0) params.set('statuses', filters.statuses.join(','));
    if (filters.sources.length > 0) params.set('sources', filters.sources.join(','));
    if (filters.tags.length > 0) params.set('tags', filters.tags.join(','));
    if (filters.visibility !== 'all') params.set('visibility', filters.visibility);
    if (filters.onlyAttention) params.set('onlyAttention', '1');
    if (filters.q.trim()) params.set('q', filters.q.trim());
    return `${API_ROUTES.ADMIN_CALENDAR_SUMMARY}?${params.toString()}`;
  }, [view, anchorYear, filters]);

  const csvExportUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set('from', range.visibleFrom);
    params.set('to', range.visibleTo);
    if (filters.types.length > 0) params.set('types', filters.types.join(','));
    if (filters.statuses.length > 0) params.set('statuses', filters.statuses.join(','));
    if (filters.sources.length > 0) params.set('sources', filters.sources.join(','));
    if (filters.tags.length > 0) params.set('tags', filters.tags.join(','));
    if (filters.visibility !== 'all') params.set('visibility', filters.visibility);
    if (filters.onlyAttention) params.set('onlyAttention', '1');
    if (filters.q.trim()) params.set('q', filters.q.trim());
    return `${API_ROUTES.ADMIN_CALENDAR_EXPORT}?${params.toString()}`;
  }, [range.visibleFrom, range.visibleTo, filters]);

  const eventsApi = useApi<CalendarEventsResponse>(eventsQueryUrl);
  const summaryApi = useApi<CalendarSummaryResponse>(summaryQueryUrl);
  const settingsApi = useApi<CalendarSettingsRecord>(API_ROUTES.ADMIN_CALENDAR_SETTINGS);

  const timezone = eventsApi.data?.timezone ?? settingsApi.data?.timezone ?? CALENDAR_DEFAULTS.TIMEZONE;
  const todayDate = useMemo(() => getTodayInTimezone(new Date(), timezone), [timezone]);

  const events = useMemo(() => {
    const raw = eventsApi.data?.events ?? [];
    if (Object.keys(optimisticOverrides).length === 0) return raw;
    return raw.map((ev) => {
      const patch = optimisticOverrides[ev.id];
      return patch ? { ...ev, date: patch.date, endDate: patch.endDate } : ev;
    });
  }, [eventsApi.data?.events, optimisticOverrides]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      eventsApi.mutate(),
      summaryQueryUrl ? summaryApi.mutate() : Promise.resolve(),
      settingsApi.mutate(),
    ]);
  }, [eventsApi, summaryApi, summaryQueryUrl, settingsApi]);

  const handleNavigate = useCallback(
    (delta: -1 | 1) => {
      setAnchorDate((prev) => shiftAnchorDate(view, prev, delta));
    },
    [view],
  );

  const handleToday = useCallback(() => {
    setAnchorDate(todayDate);
  }, [todayDate]);

  // Keyboard shortcuts: M/W/D/A/Y switch views, T = today, N = new event, [ / ] prev/next
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'm') setView('month');
      else if (key === 'w') setView('week');
      else if (key === 'd') setView('day');
      else if (key === 'a') setView('agenda');
      else if (key === 'y') setView('year');
      else if (key === 't') handleToday();
      else if (key === '[') handleNavigate(-1);
      else if (key === ']') handleNavigate(1);
      else if (key === 'n') {
        e.preventDefault();
        setEditingCustomEvent(null);
        setCustomModalDate(anchorDate);
        setCustomModalType('custom');
        setCustomModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anchorDate, handleNavigate, handleToday]);

  const executeReschedule = useCallback(
    async (event: CalendarEventDto, targetDate: string, isUndo = false) => {
      const previousDate = event.date;
      const previousEndDate = event.endDate;

      // Optimistic move
      setOptimisticOverrides((prev) => ({
        ...prev,
        [event.id]: { date: targetDate, endDate: previousEndDate },
      }));

      try {
        const res = await http.post<CalendarRescheduleResult>(
          API_ROUTES.ADMIN_CALENDAR_RESCHEDULE,
          {
            sourceModel: event.sourceModel,
            sourceId: event.sourceId,
            targetDate,
          },
        );
        setOptimisticOverrides((prev) => {
          const next = { ...prev };
          delete next[event.id];
          return next;
        });
        await refreshAll();

        const warningText =
          res.data?.warnings && res.data.warnings.length > 0
            ? res.data.warnings[0]
            : undefined;

        toast.notify({
          variant: 'success',
          title: isUndo
            ? `Restored "${event.title}" to ${targetDate}`
            : `Moved "${event.title}" to ${targetDate}`,
          description: warningText,
          action: isUndo
            ? undefined
            : {
                label: 'Undo',
                onClick: () => {
                  void executeReschedule(
                    { ...event, date: targetDate, endDate: res.data?.event.endDate ?? previousEndDate },
                    previousDate,
                    true,
                  );
                },
              },
        });
      } catch (err) {
        // Rollback optimistic update
        setOptimisticOverrides((prev) => {
          const next = { ...prev };
          delete next[event.id];
          return next;
        });
        toast.error(
          'Could not reschedule event',
          err instanceof Error ? err.message : 'Check daily cap or quiet date rules.',
        );
      }
    },
    [refreshAll, toast],
  );

  const handleGenerateDayPost = async (dateKey: string) => {
    setGeneratingPost(true);
    try {
      const res = await http.post<{ post: { id: string; title: string } }>(
        API_ROUTES.ADMIN_CALENDAR_GENERATE_DAY_POST,
        { date: dateKey },
      );
      toast.success(
        'LinkedIn draft generated for this day',
        res.data?.post.title
          ? `"${res.data.post.title}" saved to Review Queue.`
          : 'Draft added to your calendar.',
      );
      await refreshAll();
    } catch (err) {
      toast.error(
        'Draft generation failed',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setGeneratingPost(false);
    }
  };

  const handleQuickAddCustom = (dateKey: string, presetType: CustomCalendarEventType = 'custom') => {
    setEditingCustomEvent(null);
    setCustomModalDate(dateKey);
    setCustomModalType(presetType);
    setCustomModalOpen(true);
  };

  const handleQuickAddLinkedin = (dateKey: string) => {
    router.push(`${ADMIN_ROUTES.LINKEDIN}?date=${dateKey}`);
  };

  const handleSavePreset = async (name: string) => {
    try {
      await http.post(API_ROUTES.ADMIN_CALENDAR_PRESETS, {
        name,
        types: filters.types,
        statuses: filters.statuses,
        visibility: filters.visibility,
        onlyAttention: filters.onlyAttention,
        tags: filters.tags,
      });
      toast.success(`Preset "${name}" saved`);
      await refreshAll();
    } catch (err) {
      toast.error(
        'Failed to save preset',
        err instanceof Error ? err.message : 'Please check preset details.',
      );
    }
  };

  const handleDeletePreset = async (id: string) => {
    try {
      await http.delete(`${API_ROUTES.ADMIN_CALENDAR_PRESETS}?id=${encodeURIComponent(id)}`);
      toast.info('Filter preset deleted');
      await refreshAll();
    } catch (err) {
      toast.error(
        'Failed to delete preset',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const handleApplyPreset = (preset: CalendarPresetRecord) => {
    setFilters({
      types: preset.types,
      statuses: preset.statuses,
      sources: [],
      tags: preset.tags,
      visibility: preset.visibility,
      onlyAttention: preset.onlyAttention,
      q: '',
    });
    setSearchInput('');
    toast.info(`Applied preset: ${preset.name}`);
  };

  const handleResetFilters = () => {
    setFilters({
      types: [],
      statuses: [],
      sources: [],
      tags: [],
      visibility: 'all',
      onlyAttention: false,
      q: '',
    });
    setSearchInput('');
  };

  const handleOpenDay = (dateKey: string) => {
    setAnchorDate(dateKey);
    setView('day');
  };

  const handleJumpToEvent = (event: CalendarEventDto) => {
    setAnchorDate(event.date);
    setSelectedEvent(event);
  };

  const presets = eventsApi.data?.presets ?? settingsApi.data?.savedPresets ?? [];
  const quietDates = eventsApi.data?.quietDates ?? [];

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Unified Operations & Publishing"
          title="Activity Calendar"
          subtitle={`Everything happening across LinkedIn, portfolio content, inquiries, learning, and automation in ${timezone}.`}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={PUBLIC_ROUTES.ACTIVITY}
            className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
          >
            <span>Public View</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href={`${ADMIN_ROUTES.SETTINGS}?tab=calendar`}
            className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Visibility Settings</span>
          </Link>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setExportModalOpen(true)}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Export / iCal
          </Button>
          <Button
            size="sm"
            onClick={() => handleQuickAddCustom(anchorDate, 'custom')}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            New Event
          </Button>
        </div>
      </div>

      {/* Upcoming & Overdue Attention Strip */}
      <UpcomingAttentionStrip
        strip={eventsApi.data?.attentionStrip}
        onSelectEvent={setSelectedEvent}
        onFilterAttention={() =>
          setFilters((prev) => ({ ...prev, onlyAttention: true }))
        }
      />

      {/* Toolbar: Today / Prev / Next / Title + View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleToday}>
            Today
          </Button>
          <div className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              aria-label="Previous period"
              className="inline-flex h-9 w-9 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              aria-label="Next period"
              className="inline-flex h-9 w-9 items-center justify-center border-l border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="ml-1 text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
            {formatViewHeading(view, anchorDate)}
          </h2>
          <span className="hidden text-xs tabular-nums text-[var(--text-muted)] lg:inline">
            · {events.length} {events.length === 1 ? 'event' : 'events'} in window
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Calendar view mode"
          className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
        >
          {CALENDAR_VIEWS.map((v) => {
            const active = view === v;
            return (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(v)}
                className={cn(
                  'min-h-8 whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-teal)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {VIEW_LABELS[v]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters + Type Legend + Saved Presets */}
      <CalendarFiltersBar
        filters={filters}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onChangeFilters={setFilters}
        onResetFilters={handleResetFilters}
        countsByType={eventsApi.data?.countsByType ?? {}}
        availableTags={eventsApi.data?.availableTags ?? []}
        availableSources={eventsApi.data?.availableSources ?? []}
        presets={presets}
        onApplyPreset={handleApplyPreset}
        onSavePreset={handleSavePreset}
        onDeletePreset={handleDeletePreset}
        searchMatches={events}
        onJumpToEvent={handleJumpToEvent}
      />

      {/* Main Calendar Canvas */}
      {eventsApi.error && !eventsApi.data ? (
        <ErrorState
          title="Could not load calendar events"
          description={eventsApi.error.message}
          onRetry={() => void refreshAll()}
        />
      ) : view === 'year' ? (
        summaryApi.isLoading && !summaryApi.data ? (
          <CalendarViewSkeleton view="year" />
        ) : summaryApi.error && !summaryApi.data ? (
          <ErrorState
            title="Could not load annual heatmap"
            description={summaryApi.error.message}
            onRetry={() => void summaryApi.mutate()}
          />
        ) : (
          <CalendarYearHeatmap
            year={anchorYear}
            days={summaryApi.data?.days ?? []}
            totalEvents={summaryApi.data?.totalEvents ?? 0}
            activeDays={summaryApi.data?.activeDays ?? 0}
            selectedDate={anchorDate}
            onSelectDay={handleOpenDay}
          />
        )
      ) : eventsApi.isLoading && !eventsApi.data ? (
        <CalendarViewSkeleton view={view} />
      ) : view === 'month' ? (
        <CalendarMonthGrid
          anchorDate={anchorDate}
          todayDate={todayDate}
          events={events}
          quietDates={quietDates}
          onSelectEvent={setSelectedEvent}
          onOpenDay={handleOpenDay}
          onQuickAddCustom={handleQuickAddCustom}
          onQuickAddLinkedin={handleQuickAddLinkedin}
          onDragReschedule={(ev, targetDate) => void executeReschedule(ev, targetDate)}
        />
      ) : view === 'week' ? (
        <CalendarWeekView
          anchorDate={anchorDate}
          todayDate={todayDate}
          events={events}
          quietDates={quietDates}
          onSelectEvent={setSelectedEvent}
          onOpenDay={handleOpenDay}
          onQuickAddCustom={(d) => handleQuickAddCustom(d, 'custom')}
          onDragReschedule={(ev, targetDate) => void executeReschedule(ev, targetDate)}
        />
      ) : view === 'day' ? (
        <CalendarDayView
          dateKey={anchorDate}
          events={events}
          isQuiet={quietDates.includes(anchorDate)}
          generatingPost={generatingPost}
          onGenerateDayPost={(d) => void handleGenerateDayPost(d)}
          onQuickAddCustom={(d) => handleQuickAddCustom(d, 'custom')}
          onSelectEvent={setSelectedEvent}
        />
      ) : (
        <CalendarAgendaList
          events={events}
          searchQuery={filters.q}
          onSelectEvent={setSelectedEvent}
          onOpenDay={handleOpenDay}
          emptyAction={
            <Button
              size="sm"
              variant="secondary"
              onClick={handleResetFilters}
              leftIcon={<CalendarDays className="h-3.5 w-3.5" />}
            >
              Reset Filters
            </Button>
          }
        />
      )}

      {/* Shortcuts hint footer */}
      <div className="hidden flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] md:flex">
        <span>Shortcuts:</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">M</kbd> Month</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">W</kbd> Week</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">D</kbd> Day</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">A</kbd> Agenda</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">Y</kbd> Year</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">T</kbd> Today</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">[</kbd> / <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">]</kbd> Prev/Next</span>
        <span><kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono">N</kbd> New event</span>
      </div>

      {/* Side Drawer for Event Details & Quick Actions */}
      <CalendarEventDrawer
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onEditCustomEvent={(ev) => {
          setSelectedEvent(null);
          setEditingCustomEvent(ev);
          setCustomModalDate(ev.date);
          setCustomModalOpen(true);
        }}
        onRescheduleEvent={async (ev, targetDate) => {
          await executeReschedule(ev, targetDate);
        }}
        onRefresh={refreshAll}
      />

      {/* Custom Event Create / Edit Modal */}
      <CustomEventModal
        open={customModalOpen}
        onClose={() => {
          setCustomModalOpen(false);
          setEditingCustomEvent(null);
        }}
        defaultDate={customModalDate}
        defaultType={customModalType}
        editingEvent={editingCustomEvent}
        onSaved={refreshAll}
      />

      {/* Export / Private iCal Modal */}
      <CalendarExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        settings={settingsApi.data ?? null}
        csvExportUrl={csvExportUrl}
        onSettingsUpdated={(updated) => {
          void settingsApi.mutate(updated, { revalidate: false });
        }}
      />
    </div>
  );
}
