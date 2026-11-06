import { Suspense } from 'react';
import { LinkedinStudioSkeleton, LinkedinStudioWorkspace } from '@/components/admin/linkedin';
import { ErrorBoundary } from '@/components/ui';

export default function AdminLinkedinStudioPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<LinkedinStudioSkeleton />}>
        <LinkedinStudioWorkspace />
      </Suspense>
    </ErrorBoundary>
  );
}
