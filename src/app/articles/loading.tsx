import { ArticlesGridSkeleton, Skeleton } from '@/components/ui/skeleton';

export default function ArticlesLoading() {
  return (
    <div className="container-page py-12 md:py-16 space-y-10">
      <div className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10 w-80 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-28 w-full rounded-[var(--radius-xl)]" />
      <ArticlesGridSkeleton count={6} />
    </div>
  );
}
