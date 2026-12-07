import dynamic from 'next/dynamic';
import { QueriesSkeleton } from '@/components/admin/queries/queries-skeleton';
import { ErrorBoundary } from '@/components/ui';

const QueriesWorkspace = dynamic(
  () => import('@/components/admin/queries/queries-workspace').then((m) => m.QueriesWorkspace),
  { loading: () => <QueriesSkeleton /> },
);

export default function AdminQueriesPage() {
  return (
    <ErrorBoundary>
      <QueriesWorkspace />
    </ErrorBoundary>
  );
}
