import type { Metadata } from 'next';
import { SeoManagerWorkspace } from '@/components/admin/system';
import { ErrorBoundary } from '@/components/ui';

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
