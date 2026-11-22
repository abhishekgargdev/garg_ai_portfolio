import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { AnalyticsSkeleton } from '@/components/admin/system/system-skeletons';
import { ErrorBoundary } from '@/components/ui';

const AnalyticsWorkspace = dynamic(
  () => import('@/components/admin/system/analytics-workspace').then((m) => m.AnalyticsWorkspace),
  { loading: () => <AnalyticsSkeleton /> },
);

export const metadata: Metadata = {
  title: 'Analytics · Admin',
};

export default function AdminAnalyticsPage() {
  return (
    <ErrorBoundary>
      <AnalyticsWorkspace />
    </ErrorBoundary>
  );
}
