import type { Metadata } from 'next';
import nextDynamic from 'next/dynamic';
import { ErrorBoundary, TableSkeleton } from '@/components/ui';

const ChatsOverviewClient = nextDynamic(
  () => import('@/components/admin/chats/chats-overview-client').then((m) => m.ChatsOverviewClient),
  { loading: () => <TableSkeleton rows={6} /> },
);

export const metadata: Metadata = {
  title: 'AI Chats — Admin Console',
  description: 'Review visitor chatbot conversations, insights, and answer improvements.',
};

export const dynamic = 'force-dynamic';

export default function AdminChatsPage() {
  return (
    <ErrorBoundary>
      <ChatsOverviewClient />
    </ErrorBoundary>
  );
}
