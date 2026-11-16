'use client';

import { useMemo } from 'react';
import { addDaysToDateKey } from '@/lib/linkedin/timezone';
import { cn } from '@/lib/utils';
import type { CalendarDaySummary } from '@/types/calendar';
import { formatReadableDateKey, parseDateKeyParts } from './calendar-ui-helpers';

export interface CalendarYearHeatmapProps {
  year: number;
  days: CalendarDaySummary[];
  totalEvents: number;
  activeDays: number;
  selectedDate?: string | null;
  onSelectDay: (dateKey: string) => void;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getIntensityClass(count: number, max: number): string {
  if (count <= 0) return 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]';
  const ratio = max > 0 ? count / max : 1;
  if (ratio <= 0.25) return 'bg-teal-500/25 border-teal-500/35';
  if (ratio <= 0.5) return 'bg-teal-500/45 border-teal-500/55';
  if (ratio <= 0.75) return 'bg-teal-500/70 border-teal-400/70';
  return 'bg-teal-400 border-sky-400';
}

export function CalendarYearHeatmap({
  year,
  days,
  totalEvents,
  activeDays,
  selectedDate,
  onSelectDay,
}: CalendarYearHeatmapProps) {
  const countMap = useMemo(() => {
    const map = new Map<string, CalendarDaySummary>();
    for (const d of days) {
      map.set(d.date, d);
    }
    return map;
  }, [days]);

  const maxCount = useMemo(
    () => days.reduce((acc, d) => Math.max(acc, d.count), 0),
    [days],
  );

  const { weeks, monthMarkers } = useMemo(() => {
    const jan1 = `${year}-01-01`;
    const dec31 = `${year}-12-31`;
    const jan1Date = new Date(Date.UTC(year, 0, 1));
    const startOffset = jan1Date.getUTCDay();
    const gridStart = addDaysToDateKey(jan1, -startOffset);

    const builtWeeks: Array<Array<{ dateKey: string; inYear: boolean }>> = [];
    const markers: Array<{ weekIndex: number; label: string }> = [];
    const seenMonths = new Set<number>();

    let cursor = gridStart;
    for (let w = 0; w < 54; w += 1) {
      const column: Array<{ dateKey: string; inYear: boolean }> = [];
      for (let d = 0; d < 7; d += 1) {
        const parts = parseDateKeyParts(cursor);
        const inYear = parts.year === year;
        if (inYear && !seenMonths.has(parts.month) && parts.day <= 7) {
          seenMonths.add(parts.month);
          markers.push({ weekIndex: w, label: MONTH_LABELS[parts.month - 1] ?? '' });
        }
        column.push({ dateKey: cursor, inYear });
        cursor = addDaysToDateKey(cursor, 1);
      }
      builtWeeks.push(column);
      if (cursor > dec31 && builtWeeks.length >= 52) break;
    }

    return { weeks: builtWeeks, monthMarkers: markers };
  }, [year]);

  return (
    <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            {year} Activity Heatmap
          </span>
          <span>·</span>
          <span className="tabular-nums">
            <strong className="text-[var(--text-primary)]">{totalEvents}</strong> events
          </span>
          <span>·</span>
          <span className="tabular-nums">
            <strong className="text-[var(--text-primary)]">{activeDays}</strong> active days
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]" aria-label="Activity intensity scale">
          <span>Less</span>
          <span className="h-3 w-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]" />
          <span className="h-3 w-3 rounded-[2px] border border-teal-500/35 bg-teal-500/25" />
          <span className="h-3 w-3 rounded-[2px] border border-teal-500/55 bg-teal-500/45" />
          <span className="h-3 w-3 rounded-[2px] border border-teal-400/70 bg-teal-500/70" />
          <span className="h-3 w-3 rounded-[2px] border border-sky-400 bg-teal-400" />
          <span>More</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="inline-flex flex-col gap-1.5">
          {/* Month labels */}
          <div className="relative ml-7 h-4 text-[11px] text-[var(--text-muted)]">
            {monthMarkers.map((m) => (
              <span
                key={`${m.label}-${m.weekIndex}`}
                style={{ left: `${m.weekIndex * 16}px` }}
                className="absolute top-0"
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex gap-1.5">
            {/* Weekday labels */}
            <div className="flex w-6 flex-col justify-between py-0.5 text-[10px] text-[var(--text-muted)]">
              <span>Sun</span>
              <span>Tue</span>
              <span>Thu</span>
              <span>Sat</span>
            </div>

            {/* 52-53 week columns */}
            <div className="flex gap-1" role="grid" aria-label={`${year} activity contribution grid`}>
              {weeks.map((week, wIdx) => (
                <div key={wIdx} role="row" className="flex flex-col gap-1">
                  {week.map((day) => {
                    if (!day.inYear) {
                      return <span key={day.dateKey} className="h-3 w-3" aria-hidden="true" />;
                    }
                    const summary = countMap.get(day.dateKey);
                    const count = summary?.count ?? 0;
                    const isSelected = selectedDate === day.dateKey;
                    const label = `${formatReadableDateKey(day.dateKey)}: ${count} ${count === 1 ? 'event' : 'events'}`;

                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        onClick={() => onSelectDay(day.dateKey)}
                        title={label}
                        aria-label={label}
                        className={cn(
                          'h-3 w-3 rounded-[2px] border transition-transform hover:scale-125 focus:outline-none focus:ring-2 focus:ring-[var(--accent-teal)] cursor-pointer',
                          getIntensityClass(count, maxCount),
                          isSelected && 'ring-2 ring-[var(--accent-sky)]',
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-[var(--text-muted)]">
        Click any square to inspect every event logged on that date.
      </p>
    </div>
  );
}
