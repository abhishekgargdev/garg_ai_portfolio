'use client';

import { SectionManager } from '@/components/admin/section-manager';
import { ErrorBoundary } from '@/components/ui';
import { ChatsSubnav } from '@/components/admin/chats/chats-subnav';
import { ChatCoveragePanel } from '@/components/admin/chats/chat-coverage-panel';
import { ChatPlaygroundPanel } from '@/components/admin/chats/chat-playground-panel';

export function ChatsKnowledgeClient() {
  return (
    <div className="space-y-6">
      <ChatsSubnav />

      <ErrorBoundary>
        <ChatPlaygroundPanel />
      </ErrorBoundary>

      <ErrorBoundary>
        <ChatCoveragePanel />
      </ErrorBoundary>

      <ErrorBoundary>
        <SectionManager sectionKey="chatbot-knowledge" />
      </ErrorBoundary>
    </div>
  );
}
