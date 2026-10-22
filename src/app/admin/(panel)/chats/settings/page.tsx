import type { Metadata } from 'next';
import { ChatsSettingsClient } from '@/components/admin/chats';

export const metadata: Metadata = {
  title: 'Chatbot Settings & Privacy — Admin Console',
  description: 'Configure chatbot identity, guardrails, model routing, retention policies, and blocked visitors.',
};

export const dynamic = 'force-dynamic';

export default function AdminChatsSettingsPage() {
  return <ChatsSettingsClient />;
}
