import { Suspense } from 'react';
import { ProfileSyncSkeleton, ProfileSyncWorkspace } from '@/components/admin/linkedin';
import { ErrorBoundary } from '@/components/ui';

export default function AdminLinkedinProfileSyncPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<ProfileSyncSkeleton />}>
        <ProfileSyncWorkspace />
      </Suspense>
    </ErrorBoundary>
  );
}
