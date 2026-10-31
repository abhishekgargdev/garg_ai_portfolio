import type { Metadata } from 'next';
import { TopicLessonView } from '@/components/admin/learning';
import { ErrorBoundary } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Learning Lesson | Admin',
  description:
    'Interactive AI lesson with Mermaid architecture diagrams, explain-differently modes, graded quiz, and scoped follow-up coach.',
};

interface AdminLearningTopicPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminLearningTopicPage({ params }: AdminLearningTopicPageProps) {
  const { id } = await params;

  return (
    <ErrorBoundary>
      <TopicLessonView topicId={id} />
    </ErrorBoundary>
  );
}
