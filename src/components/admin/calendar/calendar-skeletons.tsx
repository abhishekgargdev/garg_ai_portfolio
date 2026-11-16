'use client';

import { Skeleton } from '@/components/ui';
import type { CalendarViewMode } from '@/constants/calendar';

export function CalendarMonthSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      aria-busy="true"
      aria-label="Loading month calendar"
    >
      <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="px-3 py-2.5">
            <Skeleton className="h-3.5 w-10" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} className="min-h-[112px] space-y-2 p-2.5">
            <Skeleton className="h-4 w-6" />
            {i % 3 === 0 && <Skeleton className="h-5 w-full" />}
            {i % 5 === 0 && <Skeleton className="h-5 w-4/5" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CalendarWeekSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-3 md:grid-cols-7"
      aria-busy="true"
      aria-label="Loading week view"
    >
      {Array.from({ length: 7 }).map((_, i) => (
        <div
          key={i}
          className="min-h-[260px] space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
        >
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-14 w-full" />
          {i % 2 === 0 && <Skeleton className="h-14 w-full" />}
        </div>
      ))}
    </div>
  );
}

export function CalendarDaySkeleton() {
  return (
    <div
      className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      aria-busy="true"
      aria-label="Loading day schedule"
    >
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-9 w-44" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export function CalendarAgendaSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading agenda">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center"
        >
          <Skeleton className="h-10 w-24 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-6 w-20 shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function CalendarHeatmapSkeleton() {
  return (
    <div
      className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      aria-busy="true"
      aria-label="Loading year activity heatmap"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-36" />
      </div>
      <Skeleton className="h-36 w-full" />
    </div>
  );
}

export function CalendarViewSkeleton({ view }: { view: CalendarViewMode }) {
  switch (view) {
    case 'week':
      return <CalendarWeekSkeleton />;
    case 'day':
      return <CalendarDaySkeleton />;
    case 'agenda':
      return <CalendarAgendaSkeleton />;
    case 'year':
      return <CalendarHeatmapSkeleton />;
    default:
      return <CalendarMonthSkeleton />;
  }
}

export function AdminCalendarPageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading activity calendar">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="h-28 w-full" />
      <CalendarMonthSkeleton />
    </div>
  );
}
