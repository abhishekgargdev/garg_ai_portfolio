import { Skeleton } from '@/components/ui';

export default function AdminLinkedinPlanLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
