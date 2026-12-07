import dynamic from 'next/dynamic';
import { ErrorBoundary, TableSkeleton } from '@/components/ui';

const SectionManager = dynamic(
  () => import('@/components/admin/section-manager/section-manager').then((m) => m.SectionManager),
  { loading: () => <TableSkeleton rows={6} /> },
);

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  return (
    <ErrorBoundary>
      <SectionManager sectionKey={section} />
    </ErrorBoundary>
  );
}
