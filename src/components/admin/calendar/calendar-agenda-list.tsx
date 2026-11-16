'use client';

import { useMemo, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Badge, EmptyState } from '@/components/ui';
import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { cn } from '@/lib/utils';
import type { CalendarEventDto } from '@/types/calendar';
import {
  CALENDAR_COLOR_CLASSES,
  CALENDAR_ICON_MAP,
  formatReadableDateKey,
  getHighlightSegments,
  getStatusBadgeVariant,
  getStatusLabel,
} from './calendar-ui-helpers';

export interface CalendarAgendaListProps {
  events: CalendarEventDto[];
  searchQuery?: string;
  onSelectEvent: (event: CalendarEventDto) => void;
  onOpenDay?: (dateKey: string) => void;
  emptyAction?: React.ReactNode;
}

const ROW_HEIGHT = 86;
const OVERSCAN = 8;
const VIEWPORT_HEIGHT = 620;

export function CalendarAgendaList({
  events,
  searchQuery = '',
  onSelectEvent,
  onOpenDay,
  emptyAction,
}: CalendarAgendaListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const sorted = useMemo(
    () =>
      [...events].sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : a.title.localeCompare(b.title),
      ),
    [events],
  );

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays className="h-5 w-5" />}
        title="No matching activity in this range"
        description="Adjust your active filters or navigate to another date window to view events."
        action={emptyAction}
      />
    );
  }

  const useWindowing = sorted.length > 40;
  const totalHeight = sorted.length * ROW_HEIGHT;
  const startIndex = useWindowing
    ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
    : 0;
  const visibleCount = useWindowing
    ? Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2
    : sorted.length;
  const endIndex = Math.min(sorted.length, startIndex + visibleCount);
  const slice = sorted.slice(startIndex, endIndex);

  const renderRow = (ev: CalendarEventDto) => {
    const Icon = CALENDAR_ICON_MAP[ev.iconKey];
    const color = CALENDAR_COLOR_CLASSES[ev.colorKey];
    const meta = CALENDAR_EVENT_TYPE_META[ev.type];
    const titleSegments = getHighlightSegments(ev.title, searchQuery);

    return (
      <div key={ev.id} className={cn(useWindowing ? 'h-[86px] py-1' : '')}>
        <button
          type="button"
          onClick={() => onSelectEvent(ev)}
          className="flex h-full w-full flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-left transition-colors hover:border-[var(--border-accent)] sm:flex-row sm:items-center cursor-pointer"
        >
          <div className="flex min-w-0 items-start gap-3">
            <div
              onClick={(e) => {
                if (onOpenDay) {
                  e.stopPropagation();
                  onOpenDay(ev.date);
                }
              }}
              className="flex w-20 shrink-0 flex-col rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-center"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {formatReadableDateKey(ev.date, { month: 'short' })}
              </span>
              <span className="text-base font-bold leading-tight tabular-nums text-[var(--text-primary)]">
                {formatReadableDateKey(ev.date, { day: '2-digit' })}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Icon className={cn('h-3.5 w-3.5 shrink-0', color.text)} aria-hidden="true" />
                <span className="font-medium text-[var(--text-secondary)]">{meta.shortLabel}</span>
                <span>·</span>
                <span>{ev.isPublic ? 'Public' : 'Private'}</span>
                {ev.endDate && ev.endDate !== ev.date && (
                  <>
                    <span>·</span>
                    <span className="tabular-nums">through {ev.endDate}</span>
                  </>
                )}
              </div>
              <p className="mt-0.5 truncate text-sm font-semibold text-[var(--text-primary)]">
                {titleSegments.map((seg, i) =>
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
              </p>
              {ev.subtitle && (
                <p className="truncate text-xs text-[var(--text-secondary)]">{ev.subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
            <Badge variant={getStatusBadgeVariant(ev.status)}>
              {getStatusLabel(ev.status)}
            </Badge>
          </div>
        </button>
      </div>
    );
  };

  if (!useWindowing) {
    return <div className="space-y-2">{slice.map(renderRow)}</div>;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span className="tabular-nums">Showing {sorted.length} chronological events (windowed list)</span>
      </div>
      <div
        ref={containerRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        style={{ maxHeight: VIEWPORT_HEIGHT }}
        className="overflow-y-auto pr-1"
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          <div
            style={{
              position: 'absolute',
              top: startIndex * ROW_HEIGHT,
              left: 0,
              right: 0,
            }}
          >
            {slice.map(renderRow)}
          </div>
        </div>
      </div>
    </div>
  );
}
