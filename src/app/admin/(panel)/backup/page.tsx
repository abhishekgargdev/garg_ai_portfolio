import type { Metadata } from 'next';
import { BackupWorkspace } from '@/components/admin/system';
import { ErrorBoundary } from '@/components/ui';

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
