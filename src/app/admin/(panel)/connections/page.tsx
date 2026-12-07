import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { ConnectionsSkeleton } from '@/components/admin/connections/connections-skeleton';
import { ErrorBoundary } from '@/components/ui';

const ConnectionsWorkspace = dynamic(
  () =>
    import('@/components/admin/connections/connections-workspace').then(
      (m) => m.ConnectionsWorkspace,
    ),
  { loading: () => <ConnectionsSkeleton /> },
);

export const metadata: Metadata = {
  title: 'Connected Accounts & Token Manager | Admin',
  description: 'Manage OAuth connections, token encryption health, and daily cron history.',
};

export default function AdminConnectionsPage() {
  return (
    <ErrorBoundary>
      <ConnectionsWorkspace />
    </ErrorBoundary>
  );
}
