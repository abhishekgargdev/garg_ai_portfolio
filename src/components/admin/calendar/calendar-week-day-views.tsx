'use client';

import { useMemo, useState } from 'react';
import { GripVertical, Plus, Sparkles } from 'lucide-react';
import { Badge, Button, EmptyState } from '@/components/ui';
import { CALENDAR_EVENT_TYPE_META, type CalendarEventType } from '@/constants/calendar';
import { cn } from '@/lib/utils';
import type { CalendarEventDto } from '@/types/calendar';
import {
  CALENDAR_COLOR_CLASSES,
  CALENDAR_ICON_MAP,
  formatReadableDateKey,
  getStatusBadgeVariant,
  getStatusLabel,
  getWeekDays,
  groupEventsByDateKey,
} from './calendar-ui-helpers';

export interface CalendarWeekViewProps {
  anchorDate: string;
  todayDate: string;
  events: CalendarEventDto[];
  quietDates: string[];
  onSelectEvent: (event: CalendarEventDto) => void;
  onOpenDay: (dateKey: string) => void;
  onQuickAddCustom: (dateKey: string) => void;
  onDragReschedule: (event: CalendarEventDto, targetDate: string) => void;
}

export function CalendarWeekView({
  anchorDate,
  todayDate,
  events,
  quietDates,
  onSelectEvent,
  onOpenDay,
  onQuickAddCustom,
  onDragReschedule,
}: CalendarWeekViewProps) {
  const days = useMemo(() => getWeekDays(anchorDate), [anchorDate]);
  const eventsByDay = useMemo(
    () => groupEventsByDateKey(events, days[0], days[6]),
    [events, days],
  );
  const quietSet = useMemo(() => new Set(quietDates), [quietDates]);
  const [dragEvent, setDragEvent] = useState<CalendarEventDto | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
      {days.map((dateKey) => {
        const dayEvents = eventsByDay.get(dateKey) ?? [];
        const isToday = dateKey === todayDate;
        const isQuiet = quietSet.has(dateKey);
        const isDragOver = dragOverDate === dateKey;

        return (
          <div
            key={dateKey}
            onDragOver={(e) => {
              if (!dragEvent) return;
              e.preventDefault();
              setDragOverDate(dateKey);
            }}
            onDragLeave={() => {
              if (dragOverDate === dateKey) setDragOverDate(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverDate(null);
              if (dragEvent && dragEvent.date !== dateKey) {
                onDragReschedule(dragEvent, dateKey);
              }
              setDragEvent(null);
            }}
            className={cn(
              'flex min-h-[260px] flex-col rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] p-3 transition-colors',
              isToday
                ? 'border-[var(--border-accent)]'
                : 'border-[var(--border-subtle)]',
              isDragOver && 'bg-teal-500/12 ring-2 ring-teal-500/60',
            )}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <button
                type="button"
                onClick={() => onOpenDay(dateKey)}
                className="text-left hover:text-[var(--accent-teal)] cursor-pointer"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {formatReadableDateKey(dateKey, { weekday: 'short' })}
                </p>
                <p
                  className={cn(
                    'text-sm font-bold tabular-nums',
                    isToday ? 'text-[var(--accent-teal)]' : 'text-[var(--text-primary)]',
                  )}
                >
                  {formatReadableDateKey(dateKey, { month: 'short', day: 'numeric' })}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onQuickAddCustom(dateKey)}
                aria-label={`Add event on ${dateKey}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {isQuiet && (
              <p className="mb-2 text-[11px] font-medium text-[var(--status-warning)]">
                Quiet date — publishing paused
              </p>
            )}

            <div className="flex flex-1 flex-col gap-2">
              {dayEvents.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No events</p>
              ) : (
                dayEvents.map((ev) => {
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
                        e.dataTransfer.setData('text/plain', ev.id);
                        setDragEvent(ev);
                      }}
                      onDragEnd={() => {
                        setDragEvent(null);
                        setDragOverDate(null);
                      }}
                      onClick={() => onSelectEvent(ev)}
                      className={cn(
                        'flex flex-col gap-1 rounded-[var(--radius-md)] border p-2 text-left transition-colors hover:brightness-110 cursor-pointer',
                        color.chip,
                        ev.editable && 'cursor-grab active:cursor-grabbing',
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        {ev.editable && (
                          <GripVertical className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                        )}
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                          {getStatusLabel(ev.status)}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs font-semibold">{ev.title}</p>
                      {ev.subtitle && (
                        <p className="line-clamp-1 text-[11px] opacity-80">{ev.subtitle}</p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface CalendarDayViewProps {
  dateKey: string;
  events: CalendarEventDto[];
  isQuiet: boolean;
  generatingPost: boolean;
  onGenerateDayPost: (dateKey: string) => void;
  onQuickAddCustom: (dateKey: string) => void;
  onSelectEvent: (event: CalendarEventDto) => void;
}

export function CalendarDayView({
  dateKey,
  events,
  isQuiet,
  generatingPost,
  onGenerateDayPost,
  onQuickAddCustom,
  onSelectEvent,
}: CalendarDayViewProps) {
  const dayEvents = useMemo(() => {
    return events.filter((ev) => {
      const end = ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
      return ev.date <= dateKey && end >= dateKey;
    });
  }, [events, dateKey]);

  const grouped = useMemo(() => {
    const map = new Map<CalendarEventType, CalendarEventDto[]>();
    for (const ev of dayEvents) {
      const list = map.get(ev.type) ?? [];
      list.push(ev);
      map.set(ev.type, list);
    }
    return Array.from(map.entries());
  }, [dayEvents]);

  return (
    <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[var(--text-primary)]">
            {formatReadableDateKey(dateKey, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            <span className="tabular-nums font-semibold text-[var(--text-secondary)]">
              {dayEvents.length}
            </span>{' '}
            {dayEvents.length === 1 ? 'item' : 'items'} scheduled or recorded
            {isQuiet ? ' · Quiet date (auto-posting paused)' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onQuickAddCustom(dateKey)}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Add Custom Event
          </Button>
          <Button
            size="sm"
            isLoading={generatingPost}
            onClick={() => onGenerateDayPost(dateKey)}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          >
            Generate a post for this day
          </Button>
        </div>
      </div>

      {grouped.length === 0 ? (
        <EmptyState
          title="Nothing logged on this day"
          description="Create a custom event or generate a contextual LinkedIn draft tailored to this date."
          action={
            <Button
              size="sm"
              isLoading={generatingPost}
              onClick={() => onGenerateDayPost(dateKey)}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              Generate a post for this day
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(([type, items]) => {
            const meta = CALENDAR_EVENT_TYPE_META[type];
            const GroupIcon = CALENDAR_ICON_MAP[meta.iconKey];
            const color = CALENDAR_COLOR_CLASSES[meta.colorKey];

            return (
              <div key={type} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <GroupIcon className={cn('h-4 w-4', color.text)} aria-hidden="true" />
                  <span>{meta.label}</span>
                  <span className="tabular-nums">({items.length})</span>
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {items.map((ev) => {
                    const Icon = CALENDAR_ICON_MAP[ev.iconKey];
                    const itemColor = CALENDAR_COLOR_CLASSES[ev.colorKey];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-left transition-colors hover:border-[var(--border-accent)] cursor-pointer"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <Icon className={cn('h-4 w-4 shrink-0', itemColor.text)} aria-hidden="true" />
                            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {ev.title}
                            </p>
                          </div>
                          {ev.subtitle && (
                            <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                              {ev.subtitle}
                            </p>
                          )}
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {ev.sourceModel} · {ev.isPublic ? 'Public' : 'Private'}
                            {ev.tags.length > 0 ? ` · ${ev.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}` : ''}
                          </p>
                        </div>
                        <Badge variant={getStatusBadgeVariant(ev.status)}>
                          {getStatusLabel(ev.status)}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
