import type { Metadata } from 'next';
import dynamic from 'next/dynamic';
import { LearningWorkspaceSkeleton } from '@/components/admin/learning/learning-skeleton';
import { ErrorBoundary } from '@/components/ui';

const LearningWorkspace = dynamic(
  () => import('@/components/admin/learning/learning-workspace').then((m) => m.LearningWorkspace),
  { loading: () => <LearningWorkspaceSkeleton /> },
);

export const metadata: Metadata = {
  title: 'Personal Learning Coach | Admin',
  description:
    'AI-powered skill gap radar, daily personalized lessons, spaced repetition, system design track, and weekly digest.',
};

export default function AdminLearningPage() {
  return (
    <ErrorBoundary>
      <LearningWorkspace />
    </ErrorBoundary>
  );
}
