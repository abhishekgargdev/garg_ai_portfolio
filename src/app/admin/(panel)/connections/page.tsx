import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConnectionsSkeleton, ConnectionsWorkspace } from '@/components/admin/connections';

export const metadata: Metadata = {
  title: 'Connected Accounts & Token Manager | Admin',
  description: 'Manage OAuth connections, token encryption health, and daily cron history.',
};

export default function AdminConnectionsPage() {
  return (
    <Suspense fallback={<ConnectionsSkeleton />}>
      <ConnectionsWorkspace />
    </Suspense>
  );
}
