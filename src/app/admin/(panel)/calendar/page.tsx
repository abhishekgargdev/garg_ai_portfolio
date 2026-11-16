import type { Metadata } from 'next';
import { Suspense } from 'react';
import {
  AdminCalendarPageSkeleton,
  AdminCalendarWorkspace,
} from '@/components/admin/calendar';

export const metadata: Metadata = {
  title: 'Activity Calendar · Admin',
  description: 'Unified activity, LinkedIn publishing, and portfolio operations calendar.',
};

export default function AdminCalendarPage() {
  return (
    <Suspense fallback={<AdminCalendarPageSkeleton />}>
      <AdminCalendarWorkspace />
    </Suspense>
  );
}
