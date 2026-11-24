import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SettingsSkeleton, SettingsWorkspace } from '@/components/admin/system';
import { ErrorBoundary } from '@/components/ui';

export const metadata: Metadata = {
  title: 'System Settings · Admin',
};

export default function AdminSettingsPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsWorkspace />
      </Suspense>
    </ErrorBoundary>
  );
}
