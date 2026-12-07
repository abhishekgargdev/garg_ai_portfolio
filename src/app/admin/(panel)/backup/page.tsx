import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { CardGridSkeleton, ErrorBoundary } from '@/components/ui';

const BackupWorkspace = dynamic(
  () => import('@/components/admin/system/backup-workspace').then((m) => m.BackupWorkspace),
  { loading: () => <CardGridSkeleton count={4} /> },
);

export const metadata: Metadata = {
  title: 'Backup & Restore · Admin',
};

export default function AdminBackupPage() {
  return (
    <ErrorBoundary>
      <BackupWorkspace />
    </ErrorBoundary>
  );
}
