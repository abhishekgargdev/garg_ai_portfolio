import { FormSkeleton, Skeleton } from '@/components/ui';

export default function AdminLoginLoading() {
  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-canvas)]">
      {/* Left desktop brand panel skeleton */}
      <div className="hidden min-h-screen border-r border-[var(--border-subtle)] p-12 lg:flex lg:w-1/2 lg:flex-col lg:justify-between xl:w-[52%]">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-[var(--radius-md)]" />
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
        <div className="mx-auto flex flex-col items-center space-y-5">
          <Skeleton className="h-56 w-56 rounded-full" />
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="flex justify-between">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>

      {/* Right form skeleton */}
      <div className="flex min-h-screen w-full flex-col justify-between px-6 py-6 lg:w-1/2 xl:w-[48%]">
        <div className="mx-auto flex w-full max-w-md items-center justify-between">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-10 w-10 rounded-[var(--radius-md)]" />
        </div>
        <div className="mx-auto my-auto w-full max-w-md py-8">
          <div className="surface-glass rounded-[var(--radius-xl)] border border-[var(--border-subtle)] p-8">
            <FormSkeleton fields={2} />
          </div>
        </div>
        <Skeleton className="mx-auto h-3 w-64" />
      </div>
    </div>
  );
}
