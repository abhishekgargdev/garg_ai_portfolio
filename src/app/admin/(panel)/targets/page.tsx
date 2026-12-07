import dynamic from 'next/dynamic';
import { TargetsSkeleton } from '@/components/admin/targets/targets-skeleton';
import { ErrorBoundary } from '@/components/ui';

const TargetsWorkspace = dynamic(
  () => import('@/components/admin/targets/targets-workspace').then((m) => m.TargetsWorkspace),
  { loading: () => <TargetsSkeleton /> },
);

export default function AdminTargetsPage() {
  return (
    <ErrorBoundary>
      <TargetsWorkspace />
    </ErrorBoundary>
  );
}
