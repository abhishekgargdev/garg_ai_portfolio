import type { Metadata } from 'next';
import { MediaLibraryWorkspace } from '@/components/admin/system';
import { ErrorBoundary } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Media Library · Admin',
};

export default function AdminMediaPage() {
  return (
    <ErrorBoundary>
      <MediaLibraryWorkspace />
    </ErrorBoundary>
  );
}
