import { Skeleton } from '@/components/ui/skeleton';

/**
 * 3-pane email-client skeleton matching the real QueriesWorkspace layout to prevent CLS.
 */
export function QueriesSkeleton() {
  return (
    <div className="grid min-h-[680px] grid-cols-1 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:grid-cols-[240px_340px_1fr]">
      {/* Left sidebar skeleton */}
      <div className="hidden border-r border-[var(--border-subtle)] p-4 lg:block">
        <Skeleton className="mb-4 h-9 w-full" />
        <div className="space-y-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between py-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-7" />
            </div>
          ))}
        </div>
        <div className="mt-6 space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>

      {/* Middle list pane skeleton */}
      <div className="border-r border-[var(--border-subtle)]">
        <div className="border-b border-[var(--border-subtle)] p-3">
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-12" />
              </div>
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Right conversation pane skeleton */}
      <div className="hidden flex-col justify-between p-6 lg:flex">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div className="space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-9 w-28" />
              <Skeleton className="h-9 w-9" />
            </div>
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-28 w-full" />
          <div className="flex justify-end">
            <Skeleton className="h-10 w-32" />
          </div>
        </div>
      </div>
    </div>
  );
}
