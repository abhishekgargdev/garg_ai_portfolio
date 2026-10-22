import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChatsOverviewClient } from '@/components/admin/chats';
import { TableSkeleton } from '@/components/ui';

export const metadata: Metadata = {
  title: 'AI Chats — Admin Console',
  description: 'Review visitor chatbot conversations, insights, and answer improvements.',
};

export const dynamic = 'force-dynamic';

export default function AdminChatsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <ChatsOverviewClient />
    </Suspense>
  );
}
