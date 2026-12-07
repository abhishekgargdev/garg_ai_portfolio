import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { MailboxesSkeleton } from '@/components/admin/mailboxes/mailboxes-skeleton';
import { ErrorBoundary } from '@/components/ui';

const MailboxesWorkspace = dynamic(
  () => import('@/components/admin/mailboxes/mailboxes-workspace').then((m) => m.MailboxesWorkspace),
  { loading: () => <MailboxesSkeleton /> },
);

export const metadata: Metadata = {
  title: 'Mailboxes & Auto-Cleanup',
  description: 'Connect multiple Gmail accounts, inspect emails safely, and run automated cleanup rules.',
};

export default function AdminMailboxesPage() {
  return (
    <ErrorBoundary>
      <MailboxesWorkspace />
    </ErrorBoundary>
  );
}
