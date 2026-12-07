import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { ErrorBoundary, FormSkeleton } from '@/components/ui';

const ProfileAdminView = dynamic(
  () => import('@/components/admin/profile/profile-admin-view').then((m) => m.ProfileAdminView),
  { loading: () => <FormSkeleton rows={7} /> },
);

export const metadata: Metadata = {
  title: 'Profile, About & Layout — Admin',
  robots: { index: false, follow: false },
};

export default function AdminProfilePage() {
  return (
    <ErrorBoundary>
      <ProfileAdminView />
    </ErrorBoundary>
  );
}
