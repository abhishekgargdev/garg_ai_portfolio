import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { ErrorBoundary, FormSkeleton } from '@/components/ui';

const EmailsStudioWorkspace = dynamic(
  () =>
    import('@/components/admin/emails/emails-studio-workspace').then(
      (m) => m.EmailsStudioWorkspace,
    ),
  { loading: () => <FormSkeleton rows={7} /> },
);

export const metadata: Metadata = {
  title: 'Email Templates Studio · Admin',
  description: 'View, add, edit, and preview EJS transactional and quick-reply email templates.',
};

export default function AdminEmailsPage() {
  return (
    <ErrorBoundary>
      <EmailsStudioWorkspace />
    </ErrorBoundary>
  );
}
