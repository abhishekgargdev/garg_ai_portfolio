import { Card, Skeleton } from '@/components/ui';

export function ConnectionsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading connected accounts">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-40 rounded-[var(--radius-md)]" />
          <Skeleton className="h-11 w-40 rounded-[var(--radius-md)]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} variant="solid" padding="sm">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-2.5 h-7 w-14" />
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} variant="glass" padding="md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded-[var(--radius-md)]" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-56" />
                </div>
              </div>
              <Skeleton className="h-6 w-24 rounded-[var(--radius-sm)]" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((__, j) => (
                <div key={j} className="space-y-1">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Skeleton className="h-11 w-28 rounded-[var(--radius-md)]" />
              <Skeleton className="h-11 w-32 rounded-[var(--radius-md)]" />
              <Skeleton className="h-11 w-28 rounded-[var(--radius-md)]" />
            </div>
          </Card>
        ))}
      </div>

      <Card variant="solid" padding="md">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-11 w-40 rounded-[var(--radius-md)]" />
        </div>
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-[var(--radius-sm)]" />
          ))}
        </div>
      </Card>
    </div>
  );
}
