import type { Metadata } from 'next';
import nextDynamic from 'next/dynamic';
import { ErrorBoundary, TableSkeleton } from '@/components/ui';

const ChatsKnowledgeClient = nextDynamic(
  () =>
    import('@/components/admin/chats/chats-knowledge-client').then((m) => m.ChatsKnowledgeClient),
  { loading: () => <TableSkeleton rows={6} /> },
);

export const metadata: Metadata = {
  title: 'Chatbot Knowledge & Playground — Admin Console',
  description: 'Manage custom chatbot FAQs, test bot answers in the Playground, and inspect portfolio knowledge coverage.',
};

export const dynamic = 'force-dynamic';

export default function AdminChatsKnowledgePage() {
  return (
    <ErrorBoundary>
      <ChatsKnowledgeClient />
    </ErrorBoundary>
  );
}
