import dynamic from 'next/dynamic';
import { ErrorBoundary, TableSkeleton } from '@/components/ui';

const ReviewQueueWorkspace = dynamic(
  () =>
    import('@/components/admin/linkedin/review-queue-workspace').then(
      (m) => m.ReviewQueueWorkspace,
    ),
  { loading: () => <TableSkeleton rows={5} /> },
);

export default function AdminLinkedinReviewPage() {
  return (
    <ErrorBoundary>
      <ReviewQueueWorkspace />
    </ErrorBoundary>
  );
}
