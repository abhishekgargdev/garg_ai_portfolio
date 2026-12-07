'use client';

import { usePathname } from 'next/navigation';
import { AdminCalendarPageSkeleton } from '@/components/admin/calendar';
import { ConnectionsSkeleton } from '@/components/admin/connections';
import { LearningWorkspaceSkeleton } from '@/components/admin/learning/learning-skeleton';
import {
  LinkedinStudioSkeleton,
  ProfileSyncSkeleton,
} from '@/components/admin/linkedin';
import { MailboxesSkeleton } from '@/components/admin/mailboxes';
import { QueriesSkeleton } from '@/components/admin/queries';
import { ResumeBuilderSkeleton } from '@/components/admin/resume/resume-skeleton';
import {
  AiHubSkeleton,
  AnalyticsSkeleton,
  SettingsSkeleton,
} from '@/components/admin/system/system-skeletons';
import { TargetsSkeleton } from '@/components/admin/targets';
import {
  CardGridSkeleton,
  DashboardSkeleton,
  FormSkeleton,
  TableSkeleton,
} from '@/components/ui';

/**
 * Route-aware page skeleton rendered while an admin segment or dynamic page chunk loads.
 */
export function AdminRouteSkeleton() {
  const pathname = usePathname() || '/admin';

  if (pathname.startsWith('/admin/targets')) return <TargetsSkeleton />;
  if (pathname.startsWith('/admin/mailboxes')) return <MailboxesSkeleton />;
  if (pathname.startsWith('/admin/connections')) return <ConnectionsSkeleton />;
  if (pathname.startsWith('/admin/linkedin/profile')) return <ProfileSyncSkeleton />;
  if (
    pathname.startsWith('/admin/linkedin/images') ||
    pathname.startsWith('/admin/linkedin/news')
  ) {
    return <CardGridSkeleton count={6} />;
  }
  if (
    pathname.startsWith('/admin/linkedin/plan') ||
    pathname.startsWith('/admin/linkedin/review')
  ) {
    return <TableSkeleton rows={5} />;
  }
  if (pathname.startsWith('/admin/linkedin')) return <LinkedinStudioSkeleton />;
  if (pathname.startsWith('/admin/queries') || pathname.startsWith('/admin/inbox')) {
    return <QueriesSkeleton />;
  }
  if (pathname.startsWith('/admin/calendar')) return <AdminCalendarPageSkeleton />;
  if (pathname.startsWith('/admin/ai')) return <AiHubSkeleton />;
  if (pathname.startsWith('/admin/analytics')) return <AnalyticsSkeleton />;
  if (pathname.startsWith('/admin/learning')) return <LearningWorkspaceSkeleton />;
  if (pathname.startsWith('/admin/resume')) return <ResumeBuilderSkeleton />;
  if (pathname.startsWith('/admin/settings')) return <SettingsSkeleton />;
  if (
    pathname.startsWith('/admin/profile') ||
    pathname.startsWith('/admin/seo') ||
    pathname.startsWith('/admin/emails') ||
    pathname.startsWith('/admin/chats/settings')
  ) {
    return <FormSkeleton rows={6} />;
  }
  if (pathname.startsWith('/admin/media') || pathname.startsWith('/admin/backup')) {
    return <CardGridSkeleton count={6} />;
  }
  if (
    pathname.startsWith('/admin/audit') ||
    pathname.startsWith('/admin/chats') ||
    pathname.startsWith('/admin/sections')
  ) {
    return <TableSkeleton rows={6} />;
  }

  return <DashboardSkeleton />;
}
