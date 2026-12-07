import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { CardGridSkeleton, ErrorBoundary } from '@/components/ui';

const ImageWorklistWorkspace = dynamic(
  () =>
    import('@/components/admin/linkedin/image-worklist-workspace').then(
      (m) => m.ImageWorklistWorkspace,
    ),
  { loading: () => <CardGridSkeleton count={6} /> },
);

export const metadata: Metadata = {
  title: 'Post Images Worklist | Admin',
  description: 'Manage LinkedIn post image prompts, uploads, and brand visual style.',
  robots: { index: false, follow: false },
};

export default function AdminLinkedinImagesPage() {
  return (
    <ErrorBoundary>
      <ImageWorklistWorkspace />
    </ErrorBoundary>
  );
}
