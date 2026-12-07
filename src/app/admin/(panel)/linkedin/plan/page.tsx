import dynamic from 'next/dynamic';
import { ErrorBoundary, TableSkeleton } from '@/components/ui';

const ContentPlanWorkspace = dynamic(
  () =>
    import('@/components/admin/linkedin/content-plan-workspace').then(
      (m) => m.ContentPlanWorkspace,
    ),
  { loading: () => <TableSkeleton rows={5} /> },
);

export default function AdminLinkedinPlanPage() {
  return (
    <ErrorBoundary>
      <ContentPlanWorkspace />
    </ErrorBoundary>
  );
}
