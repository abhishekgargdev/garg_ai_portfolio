'use client';

import { AlertTriangle, CalendarClock, ClipboardCheck, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { CalendarAttentionStrip, CalendarEventDto } from '@/types/calendar';
import { formatReadableDateKey, getStatusLabel } from './calendar-ui-helpers';

export interface UpcomingAttentionStripProps {
  strip?: CalendarAttentionStrip;
  onSelectEvent: (event: CalendarEventDto) => void;
  onFilterAttention: () => void;
}

export function UpcomingAttentionStrip({
  strip,
  onSelectEvent,
  onFilterAttention,
}: UpcomingAttentionStripProps) {
  if (!strip) return null;

  const upcoming = strip.upcomingScheduled ?? [];
  const blocked = strip.blockedItems ?? [];
  const review = strip.reviewWaiting ?? [];

  return (
    <section
      aria-label="Upcoming and attention summary"
      className="grid grid-cols-1 gap-3 lg:grid-cols-3"
    >
      {/* Next scheduled posts */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-teal)]">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Next Scheduled</span>
          </div>
          <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
            {upcoming.length}
          </span>
        </div>
        {upcoming.length === 0 ? (
          <p className="mt-2.5 text-xs text-[var(--text-muted)]">
            No upcoming scheduled posts in the next 30 days.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-1.5">
            {upcoming.slice(0, 3).map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="group flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <span className="min-w-0 truncate font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-teal)]">
                    {ev.title}
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] text-[var(--text-muted)]">
                    {formatReadableDateKey(ev.date, { month: 'short', day: 'numeric' })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Blocked or failing items */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--status-danger)]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Blocked &amp; Alerts</span>
          </div>
          <Badge variant={blocked.length > 0 ? 'danger' : 'neutral'} className="tabular-nums">
            {blocked.length}
          </Badge>
        </div>
        {blocked.length === 0 ? (
          <p className="mt-2.5 text-xs text-[var(--text-muted)]">
            All scheduled items, tokens, and cron jobs are healthy.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-1.5">
            {blocked.slice(0, 3).map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="group flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">
                    {ev.title}
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-[var(--status-danger)]">
                    {getStatusLabel(ev.status)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Waiting for review */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--status-warning)]">
            <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Waiting for Review</span>
          </div>
          <button
            type="button"
            onClick={onFilterAttention}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-teal)] hover:underline cursor-pointer"
          >
            <span className="tabular-nums">{review.length}</span>
            <span>Filter all</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
        {review.length === 0 ? (
          <p className="mt-2.5 text-xs text-[var(--text-muted)]">
            Review queue is clear — no auto-drafts or new inquiries waiting.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-1.5">
            {review.slice(0, 3).map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="group flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">
                    {ev.title}
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] text-[var(--text-muted)]">
                    {formatReadableDateKey(ev.date, { month: 'short', day: 'numeric' })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
