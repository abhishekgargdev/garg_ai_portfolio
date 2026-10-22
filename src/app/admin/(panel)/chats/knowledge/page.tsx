import type { Metadata } from 'next';
import { ChatsKnowledgeClient } from '@/components/admin/chats';

export const metadata: Metadata = {
  title: 'Chatbot Knowledge & Playground — Admin Console',
  description: 'Manage custom chatbot FAQs, test bot answers in the Playground, and inspect portfolio knowledge coverage.',
};

export const dynamic = 'force-dynamic';

export default function AdminChatsKnowledgePage() {
  return <ChatsKnowledgeClient />;
}
