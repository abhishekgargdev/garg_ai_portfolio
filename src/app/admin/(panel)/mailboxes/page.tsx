import type { Metadata } from 'next';
import { MailboxesWorkspace } from '@/components/admin/mailboxes';
import { ErrorBoundary } from '@/components/ui';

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
