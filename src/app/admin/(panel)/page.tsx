import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { DashboardSkeleton, ErrorBoundary } from '@/components/ui';

const AdminDashboardView = dynamic(
  () => import('@/components/admin/dashboard/admin-dashboard-view').then((m) => m.AdminDashboardView),
  { loading: () => <DashboardSkeleton /> },
);

export const metadata: Metadata = {
  title: 'Overview · Admin',
};

export default function AdminOverviewPage() {
  return (
    <ErrorBoundary>
      <AdminDashboardView />
    </ErrorBoundary>
  );
}
