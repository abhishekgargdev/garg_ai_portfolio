import dynamic from 'next/dynamic';
import { CardGridSkeleton, ErrorBoundary } from '@/components/ui';

const NewsWorkspace = dynamic(
  () => import('@/components/admin/linkedin/news-workspace').then((m) => m.NewsWorkspace),
  { loading: () => <CardGridSkeleton count={4} /> },
);

export default function AdminLinkedinNewsPage() {
  return (
    <ErrorBoundary>
      <NewsWorkspace />
    </ErrorBoundary>
  );
}
