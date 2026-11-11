import { Suspense } from 'react';
import { TargetsSkeleton, TargetsWorkspace } from '@/components/admin/targets';
import { ErrorBoundary } from '@/components/ui';

export default function AdminTargetsPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<TargetsSkeleton />}>
        <TargetsWorkspace />
      </Suspense>
    </ErrorBoundary>
  );
}
