'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  GripVertical,
  Linkedin,
  Plus,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { addDaysToDateKey } from '@/lib/linkedin/timezone';
import { cn } from '@/lib/utils';
import type { CalendarEventDto } from '@/types/calendar';
import {
  CALENDAR_COLOR_CLASSES,
  CALENDAR_ICON_MAP,
  WEEKDAY_SHORT_LABELS,
  formatReadableDateKey,
  getMonthGridDays,
  getStatusLabel,
  groupEventsByDateKey,
} from './calendar-ui-helpers';

export interface CalendarMonthGridProps {
  anchorDate: string;
  todayDate: string;
  events: CalendarEventDto[];
  quietDates: string[];
  onSelectEvent: (event: CalendarEventDto) => void;
  onOpenDay: (dateKey: string) => void;
  onQuickAddCustom: (dateKey: string, presetType?: 'custom' | 'achievement') => void;
  onQuickAddLinkedin: (dateKey: string) => void;
  onDragReschedule: (event: CalendarEventDto, targetDate: string) => void;
}

const MAX_CHIPS_PER_DAY = 3;

export function CalendarMonthGrid({
  anchorDate,
  todayDate,
  events,
  quietDates,
  onSelectEvent,
  onOpenDay,
  onQuickAddCustom,
  onQuickAddLinkedin,
  onDragReschedule,
}: CalendarMonthGridProps) {
  const { days, gridStart, gridEnd } = useMemo(() => getMonthGridDays(anchorDate), [anchorDate]);
  const eventsByDay = useMemo(
    () => groupEventsByDateKey(events, gridStart, gridEnd),
    [events, gridStart, gridEnd],
  );
  const quietSet = useMemo(() => new Set(quietDates), [quietDates]);

  const [dragEvent, setDragEvent] = useState<CalendarEventDto | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [morePopoverDate, setMorePopoverDate] = useState<string | null>(null);
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);
  const [focusedDate, setFocusedDate] = useState<string>(anchorDate);

  const cellRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const normalizedRange = useMemo(() => {
    if (!rangeStart || !rangeEnd) return null;
    return rangeStart <= rangeEnd
      ? { from: rangeStart, to: rangeEnd }
      : { from: rangeEnd, to: rangeStart };
  }, [rangeStart, rangeEnd]);

  const rangeSummary = useMemo(() => {
    if (!normalizedRange) return null;
    const seen = new Set<string>();
    const counts: Record<string, number> = {};
    for (const ev of events) {
      const evEnd = ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
      if (ev.date <= normalizedRange.to && evEnd >= normalizedRange.from && !seen.has(ev.id)) {
        seen.add(ev.id);
        counts[ev.type] = (counts[ev.type] ?? 0) + 1;
      }
    }
    return {
      total: seen.size,
      counts,
    };
  }, [events, normalizedRange]);

  const handleCellKeyDown = useCallback(
    (e: React.KeyboardEvent, dateKey: string) => {
      let nextDate: string | null = null;
      if (e.key === 'ArrowRight') nextDate = addDaysToDateKey(dateKey, 1);
      else if (e.key === 'ArrowLeft') nextDate = addDaysToDateKey(dateKey, -1);
      else if (e.key === 'ArrowDown') nextDate = addDaysToDateKey(dateKey, 7);
      else if (e.key === 'ArrowUp') nextDate = addDaysToDateKey(dateKey, -7);
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpenDay(dateKey);
        return;
      }
      if (nextDate && cellRefs.current[nextDate]) {
        e.preventDefault();
        setFocusedDate(nextDate);
        cellRefs.current[nextDate]?.focus();
      }
    },
    [onOpenDay],
  );

  const handleDaySurfaceClick = (e: React.MouseEvent, dateKey: string) => {
    if (e.shiftKey) {
      e.preventDefault();
      if (!rangeStart) {
        setRangeStart(dateKey);
        setRangeEnd(dateKey);
      } else {
        setRangeEnd(dateKey);
      }
      return;
    }
    setMorePopoverDate(null);
    setQuickAddDate((prev) => (prev === dateKey ? null : dateKey));
  };

  const rows = useMemo(() => {
    const out: Array<typeof days> = [];
    for (let i = 0; i < days.length; i += 7) {
      out.push(days.slice(i, i + 7));
    }
    return out;
  }, [days]);

  return (
    <div className="space-y-3">
      {/* Period selection summary banner (Shift+Click two dates) */}
      {normalizedRange && rangeSummary && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-teal)]" aria-hidden="true" />
            <span className="font-semibold text-[var(--text-primary)]">
              Period {formatReadableDateKey(normalizedRange.from, { month: 'short', day: 'numeric' })}{' '}
              – {formatReadableDateKey(normalizedRange.to, { month: 'short', day: 'numeric', year: 'numeric' })}:
            </span>
            <span className="tabular-nums font-semibold text-[var(--accent-teal)]">
              {rangeSummary.total} events
            </span>
            <span className="text-[var(--text-secondary)]">
              {Object.entries(rangeSummary.counts)
                .map(([type, count]) => {
                  const label =
                    CALENDAR_EVENT_TYPE_META[type as keyof typeof CALENDAR_EVENT_TYPE_META]?.shortLabel ??
                    type;
                  return `${count} ${label}`;
                })
                .join(' · ')}
            </span>
          </div>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              setRangeStart(null);
              setRangeEnd(null);
            }}
            leftIcon={<X className="h-3.5 w-3.5" />}
          >
            Clear Range
          </Button>
        </div>
      )}

      <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div
          role="grid"
          aria-label="Monthly activity calendar"
          className="min-w-[780px]"
        >
          {/* Weekday header row */}
          <div
            role="row"
            className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70"
          >
            {WEEKDAY_SHORT_LABELS.map((day) => (
              <div
                key={day}
                role="columnheader"
                className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {day}
              </div>
            ))}
          </div>

          {/* 6 Week rows */}
          {rows.map((week, rowIdx) => (
            <div
              key={rowIdx}
              role="row"
              className="grid grid-cols-7 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] last:border-b-0"
            >
              {week.map((cell) => {
                const dayEvents = eventsByDay.get(cell.dateKey) ?? [];
                const visibleEvents = dayEvents.slice(0, MAX_CHIPS_PER_DAY);
                const hiddenCount = Math.max(0, dayEvents.length - MAX_CHIPS_PER_DAY);
                const isToday = cell.dateKey === todayDate;
                const isQuiet = quietSet.has(cell.dateKey);
                const isDragOver = dragOverDate === cell.dateKey;
                const isInRange =
                  normalizedRange &&
                  cell.dateKey >= normalizedRange.from &&
                  cell.dateKey <= normalizedRange.to;

                return (
                  <div
                    key={cell.dateKey}
                    ref={(el) => {
                      cellRefs.current[cell.dateKey] = el;
                    }}
                    role="gridcell"
                    tabIndex={cell.dateKey === focusedDate ? 0 : -1}
                    aria-label={`${formatReadableDateKey(cell.dateKey)}, ${dayEvents.length} events${isQuiet ? ', quiet date' : ''}`}
                    onKeyDown={(e) => handleCellKeyDown(e, cell.dateKey)}
                    onClick={(e) => handleDaySurfaceClick(e, cell.dateKey)}
                    onDragOver={(e) => {
                      if (!dragEvent) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOverDate(cell.dateKey);
                    }}
                    onDragLeave={() => {
                      if (dragOverDate === cell.dateKey) setDragOverDate(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverDate(null);
                      if (dragEvent && dragEvent.date !== cell.dateKey) {
                        onDragReschedule(dragEvent, cell.dateKey);
                      }
                      setDragEvent(null);
                    }}
                    className={cn(
                      'group relative flex min-h-[124px] flex-col gap-1 p-2 transition-colors focus:z-10 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[var(--accent-teal)]',
                      !cell.inMonth && 'bg-[var(--bg-canvas)]/45 text-[var(--text-muted)]',
                      isInRange && 'bg-[var(--accent-soft)]',
                      isDragOver && 'bg-teal-500/15 ring-2 ring-inset ring-teal-500/60',
                    )}
                  >
                    {/* Date number header */}
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDay(cell.dateKey);
                        }}
                        className={cn(
                          'inline-flex h-6 min-w-6 items-center justify-center rounded-[var(--radius-sm)] px-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                          isToday
                            ? 'accent-gradient-bg text-[#050a14]'
                            : cell.inMonth
                              ? 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                              : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]',
                        )}
                      >
                        {cell.dayNumber}
                      </button>

                      <div className="flex items-center gap-1">
                        {isQuiet && (
                          <span
                            title="Quiet date — scheduled posting paused"
                            className="text-[10px] font-medium text-[var(--status-warning)]"
                          >
                            Quiet
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuickAddDate((prev) =>
                              prev === cell.dateKey ? null : cell.dateKey,
                            );
                            setMorePopoverDate(null);
                          }}
                          aria-label={`Quick add event on ${cell.dateKey}`}
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {/* Event chips (icon + title + concise status text; draggable if editable) */}
                    <div className="flex flex-1 flex-col gap-1">
                      {visibleEvents.map((ev) => {
                        const Icon = CALENDAR_ICON_MAP[ev.iconKey];
                        const color = CALENDAR_COLOR_CLASSES[ev.colorKey];
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            draggable={ev.editable}
                            onDragStart={(e) => {
                              if (!ev.editable) {
                                e.preventDefault();
                                return;
                              }
                              e.stopPropagation();
                              e.dataTransfer.setData('text/plain', ev.id);
                              e.dataTransfer.effectAllowed = 'move';
                              setDragEvent(ev);
                            }}
                            onDragEnd={() => {
                              setDragEvent(null);
                              setDragOverDate(null);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEvent(ev);
                            }}
                            title={`${ev.title} (${getStatusLabel(ev.status)})${ev.editable ? ' — Drag to reschedule' : ''}`}
                            className={cn(
                              'flex w-full items-center gap-1 rounded-[var(--radius-sm)] border px-1.5 py-1 text-left text-[11px] font-medium leading-tight transition-transform hover:brightness-110 cursor-pointer',
                              color.chip,
                              ev.editable && 'cursor-grab active:cursor-grabbing',
                              ev.needsAttention && 'ring-1 ring-[var(--status-warning)]/60',
                            )}
                          >
                            {ev.editable && (
                              <GripVertical
                                className="h-2.5 w-2.5 shrink-0 opacity-60"
                                aria-hidden="true"
                              />
                            )}
                            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                            <span className="shrink-0 text-[9px] uppercase tracking-tight opacity-75">
                              {getStatusLabel(ev.status).slice(0, 6)}
                            </span>
                          </button>
                        );
                      })}

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMorePopoverDate((prev) =>
                              prev === cell.dateKey ? null : cell.dateKey,
                            );
                            setQuickAddDate(null);
                          }}
                          className="mt-0.5 self-start rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-teal)] hover:bg-[var(--accent-soft)] cursor-pointer"
                        >
                          +{hiddenCount} more
                        </button>
                      )}
                    </div>

                    {/* +N more popover */}
                    {morePopoverDate === cell.dateKey && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-1 top-8 z-30 w-64 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 shadow-[var(--shadow-elevated)]"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {formatReadableDateKey(cell.dateKey, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMorePopoverDate(null)}
                            aria-label="Close day overflow list"
                            className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="max-h-56 space-y-1 overflow-y-auto">
                          {dayEvents.map((ev) => {
                            const Icon = CALENDAR_ICON_MAP[ev.iconKey];
                            const color = CALENDAR_COLOR_CLASSES[ev.colorKey];
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => {
                                  setMorePopoverDate(null);
                                  onSelectEvent(ev);
                                }}
                                className={cn(
                                  'flex w-full items-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-1.5 text-left text-xs font-medium cursor-pointer',
                                  color.chip,
                                )}
                              >
                                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                                <span className="shrink-0 text-[10px] opacity-80">
                                  {getStatusLabel(ev.status)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Quick-add menu on empty day click */}
                    {quickAddDate === cell.dateKey && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-1 top-8 z-30 w-52 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-elevated)]"
                      >
                        <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                          <span>Add on {cell.dateKey}</span>
                          <button
                            type="button"
                            onClick={() => setQuickAddDate(null)}
                            aria-label="Close quick add menu"
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddDate(null);
                            onQuickAddLinkedin(cell.dateKey);
                          }}
                          className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                        >
                          <Linkedin className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                          <span>New LinkedIn post</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddDate(null);
                            onQuickAddCustom(cell.dateKey, 'custom');
                          }}
                          className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                          <span>New custom event</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddDate(null);
                            onQuickAddCustom(cell.dateKey, 'achievement');
                          }}
                          className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                        >
                          <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          <span>New achievement</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-[var(--text-muted)]">
        Tip: Drag scheduled LinkedIn posts or custom events onto another date to reschedule. Hold{' '}
        <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono text-[10px]">
          Shift
        </kbd>{' '}
        and click two dates to view a period summary.
      </p>
    </div>
  );
}
