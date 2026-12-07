import type { Metadata } from 'next';
import nextDynamic from 'next/dynamic';
import { ErrorBoundary, FormSkeleton } from '@/components/ui';

const ChatsSettingsClient = nextDynamic(
  () => import('@/components/admin/chats/chats-settings-client').then((m) => m.ChatsSettingsClient),
  { loading: () => <FormSkeleton rows={5} /> },
);

export const metadata: Metadata = {
  title: 'Chatbot Settings & Privacy — Admin Console',
  description: 'Configure chatbot identity, guardrails, model routing, retention policies, and blocked visitors.',
};

export const dynamic = 'force-dynamic';

export default function AdminChatsSettingsPage() {
  return (
    <ErrorBoundary>
      <ChatsSettingsClient />
    </ErrorBoundary>
  );
}
