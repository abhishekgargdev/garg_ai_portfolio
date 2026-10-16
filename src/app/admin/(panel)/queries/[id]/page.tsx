import { Suspense } from 'react';
import { QueriesSkeleton, QueriesWorkspace } from '@/components/admin/queries';

export default async function AdminQueryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense fallback={<QueriesSkeleton />}>
      <QueriesWorkspace initialQueryId={id} />
    </Suspense>
  );
}
