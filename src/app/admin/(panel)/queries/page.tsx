import { Suspense } from 'react';
import { QueriesSkeleton, QueriesWorkspace } from '@/components/admin/queries';

export default function AdminQueriesPage() {
  return (
    <Suspense fallback={<QueriesSkeleton />}>
      <QueriesWorkspace />
    </Suspense>
  );
}
