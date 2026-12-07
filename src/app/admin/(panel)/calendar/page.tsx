import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { AdminCalendarPageSkeleton } from '@/components/admin/calendar/calendar-skeletons';
import { ErrorBoundary } from '@/components/ui';

const AdminCalendarWorkspace = dynamic(
  () =>
    import('@/components/admin/calendar/admin-calendar-workspace').then(
      (m) => m.AdminCalendarWorkspace,
    ),
  { loading: () => <AdminCalendarPageSkeleton /> },
);

export const metadata: Metadata = {
  title: 'Activity Calendar · Admin',
  description: 'Unified activity, LinkedIn publishing, and portfolio operations calendar.',
};

export default function AdminCalendarPage() {
  return (
    <ErrorBoundary>
      <AdminCalendarWorkspace />
    </ErrorBoundary>
  );
}
