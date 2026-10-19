import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { AiHubSkeleton } from '@/components/admin/system/system-skeletons';
import { ErrorBoundary } from '@/components/ui';

const AiHubWorkspace = dynamic(
  () => import('@/components/admin/system/ai-hub-workspace').then((m) => m.AiHubWorkspace),
  { loading: () => <AiHubSkeleton /> },
);

export const metadata: Metadata = {
  title: 'AI Hub · Admin',
};

export default function AdminAiHubPage() {
  return (
    <ErrorBoundary>
      <AiHubWorkspace />
    </ErrorBoundary>
  );
}
