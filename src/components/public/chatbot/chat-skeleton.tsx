'use client';

import { Skeleton } from '@/components/ui';

/**
 * Matching skeleton placeholder displayed inside the chat panel while restoring
 * the visitor's session and message history.
 */
export function ChatSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-4" aria-busy="true" aria-label="Loading chat">
      <div className="flex items-start gap-2.5">
        <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-4/5 rounded-[var(--radius-sm)]" />
          <Skeleton className="h-4 w-3/5 rounded-[var(--radius-sm)]" />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Skeleton className="h-8 w-36 rounded-[var(--radius-md)]" />
        <Skeleton className="h-8 w-40 rounded-[var(--radius-md)]" />
        <Skeleton className="h-8 w-32 rounded-[var(--radius-md)]" />
      </div>

      <div className="mt-auto space-y-2 pt-6">
        <Skeleton className="h-11 w-full rounded-[var(--radius-md)]" />
      </div>
    </div>
  );
}
