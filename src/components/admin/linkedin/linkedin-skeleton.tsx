import { Skeleton } from '@/components/ui';

export function LinkedinStudioSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading LinkedIn Studio">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-36" />
            <Skeleton className="h-10 w-28" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-10 w-32" />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Skeleton className="h-[460px] w-full rounded-[var(--radius-lg)]" />
        </div>
        <div className="space-y-4 lg:col-span-5">
          <Skeleton className="h-[460px] w-full rounded-[var(--radius-lg)]" />
        </div>
      </div>
    </div>
  );
}

export function ProfileSyncSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading LinkedIn Profile Sync">
      <Skeleton className="h-24 w-full rounded-[var(--radius-lg)]" />
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-52 w-full rounded-[var(--radius-lg)]" />
        ))}
      </div>
    </div>
  );
}

export function NewsFeedSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading AI News Engine feed">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-36" />
            <Skeleton className="h-10 w-28" />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <Skeleton key={idx} className="h-9 w-24 rounded-[var(--radius-md)]" />
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-5 w-24" />
            </div>
            <Skeleton className="h-5 w-11/12" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-16 w-full rounded-[var(--radius-md)]" />
            <div className="flex flex-wrap gap-2 pt-1">
              <Skeleton className="h-10 w-28" />
              <Skeleton className="h-10 w-28" />
              <Skeleton className="h-10 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
