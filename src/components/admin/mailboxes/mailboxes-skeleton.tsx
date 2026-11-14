'use client';

import { Card, Skeleton } from '@/components/ui';

export function AccountCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="space-y-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Skeleton className="h-3.5 w-28" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-24 rounded-[var(--radius-md)]" />
              <Skeleton className="h-9 w-9 rounded-[var(--radius-md)]" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function UnifiedInboxSkeleton() {
  return (
    <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-5 w-5 rounded" />
          <Skeleton className="h-2.5 w-2.5 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-20 rounded-full" />
            </div>
            <Skeleton className="h-3.5 w-4/5" />
          </div>
          <Skeleton className="h-3.5 w-16 shrink-0" />
        </div>
      ))}
    </Card>
  );
}

export function CleanupRulesSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-3.5 w-5/6" />
            </div>
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-20 rounded-[var(--radius-md)]" />
              <Skeleton className="h-9 w-24 rounded-[var(--radius-md)]" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function CleanupLogsSkeleton() {
  return (
    <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="space-y-2">
            <Skeleton className="h-4 w-52" />
            <Skeleton className="h-3 w-64" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-[var(--radius-md)]" />
          </div>
        </div>
      ))}
    </Card>
  );
}

export function MailboxesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-11 w-48 rounded-[var(--radius-md)]" />
      </div>
      <AccountCardsSkeleton />
      <Skeleton className="h-11 w-80 max-w-full rounded-[var(--radius-md)]" />
      <UnifiedInboxSkeleton />
    </div>
  );
}
