'use client';

import { Skeleton } from '@/components/ui';

/**
 * Matches the floating Smart Island dimensions on desktop/tablet and slim top bar on mobile
 * so initial hydration introduces zero layout shift.
 */
export function NavSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4"
    >
      <div className="hidden h-[54px] w-full max-w-[920px] items-center justify-between gap-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-4 backdrop-blur-xl md:flex">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-4 w-24 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-16 rounded-full" />
          <Skeleton className="h-7 w-20 rounded-full" />
          <Skeleton className="h-7 w-20 rounded-full" />
          <Skeleton className="h-7 w-16 rounded-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>

      <div className="flex h-12 w-full items-center justify-between rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3.5 backdrop-blur-xl md:hidden">
        <Skeleton className="h-4 w-24 rounded-md" />
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
    </div>
  );
}
