import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { CardGridSkeleton, ErrorBoundary } from '@/components/ui';

const MediaLibraryWorkspace = dynamic(
  () =>
    import('@/components/admin/system/media-library-workspace').then(
      (m) => m.MediaLibraryWorkspace,
    ),
  { loading: () => <CardGridSkeleton count={6} /> },
);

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
