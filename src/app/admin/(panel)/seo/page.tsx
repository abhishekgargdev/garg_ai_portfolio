import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { ErrorBoundary, FormSkeleton } from '@/components/ui';

const SeoManagerWorkspace = dynamic(
  () => import('@/components/admin/system/seo-manager-workspace').then((m) => m.SeoManagerWorkspace),
  { loading: () => <FormSkeleton rows={6} /> },
);

export const metadata: Metadata = {
  title: 'SEO Manager · Admin',
};

export default function AdminSeoPage() {
  return (
    <ErrorBoundary>
      <SeoManagerWorkspace />
    </ErrorBoundary>
  );
}
