import dynamic from 'next/dynamic';
import { ProfileSyncSkeleton } from '@/components/admin/linkedin/linkedin-skeleton';
import { ErrorBoundary } from '@/components/ui';

const ProfileSyncWorkspace = dynamic(
  () =>
    import('@/components/admin/linkedin/profile-sync-workspace').then(
      (m) => m.ProfileSyncWorkspace,
    ),
  { loading: () => <ProfileSyncSkeleton /> },
);

export default function AdminLinkedinProfileSyncPage() {
  return (
    <ErrorBoundary>
      <ProfileSyncWorkspace />
    </ErrorBoundary>
  );
}
