import type { Metadata } from 'next';
import { AuditLogWorkspace } from '@/components/admin/system';
import { ErrorBoundary } from '@/components/ui';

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
