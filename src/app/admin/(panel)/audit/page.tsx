import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { ErrorBoundary, TableSkeleton } from '@/components/ui';

const AuditLogWorkspace = dynamic(
  () => import('@/components/admin/system/audit-log-workspace').then((m) => m.AuditLogWorkspace),
  { loading: () => <TableSkeleton rows={8} /> },
);

export const metadata: Metadata = {
  title: 'Audit Log · Admin',
};

export default function AdminAuditPage() {
  return (
    <ErrorBoundary>
      <AuditLogWorkspace />
    </ErrorBoundary>
  );
}
