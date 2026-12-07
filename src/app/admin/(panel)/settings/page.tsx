import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { SettingsSkeleton } from '@/components/admin/system/system-skeletons';
import { ErrorBoundary } from '@/components/ui';

const SettingsWorkspace = dynamic(
  () => import('@/components/admin/system/settings-workspace').then((m) => m.SettingsWorkspace),
  { loading: () => <SettingsSkeleton /> },
);

export const metadata: Metadata = {
  title: 'System Settings · Admin',
};

export default function AdminSettingsPage() {
  return (
    <ErrorBoundary>
      <SettingsWorkspace />
    </ErrorBoundary>
  );
}
