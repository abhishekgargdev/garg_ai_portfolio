import dynamic from 'next/dynamic';
import { LinkedinStudioSkeleton } from '@/components/admin/linkedin/linkedin-skeleton';
import { ErrorBoundary } from '@/components/ui';

const LinkedinStudioWorkspace = dynamic(
  () =>
    import('@/components/admin/linkedin/linkedin-studio-workspace').then(
      (m) => m.LinkedinStudioWorkspace,
    ),
  { loading: () => <LinkedinStudioSkeleton /> },
);

export default function AdminLinkedinStudioPage() {
  return (
    <ErrorBoundary>
      <LinkedinStudioWorkspace />
    </ErrorBoundary>
  );
}
