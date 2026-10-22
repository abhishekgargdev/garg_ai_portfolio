import { CardSkeleton, Skeleton, TableSkeleton } from '@/components/ui';

export default function AdminChatsKnowledgeLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-12 w-96 max-w-full" />
      </div>
      <CardSkeleton />
      <CardSkeleton />
      <TableSkeleton rows={5} />
    </div>
  );
}
