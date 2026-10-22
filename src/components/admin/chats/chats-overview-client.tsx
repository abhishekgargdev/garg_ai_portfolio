'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, BarChart3, MessageSquareText } from 'lucide-react';
import { ErrorBoundary, Tabs } from '@/components/ui';
import { ChatsSubnav } from '@/components/admin/chats/chats-subnav';
import { ChatConversationsTable } from '@/components/admin/chats/chat-conversations-table';
import { ChatInsightsDashboard } from '@/components/admin/chats/chat-insights-dashboard';
import { ChatImprovementsQueue } from '@/components/admin/chats/chat-improvements-queue';
import { ChatTranscriptDrawer } from '@/components/admin/chats/chat-transcript-drawer';

export function ChatsOverviewClient() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<'conversations' | 'insights' | 'improvements'>(
    'conversations',
  );
  const [liveCount, setLiveCount] = useState(0);
  const [openConversationId, setOpenConversationId] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  useEffect(() => {
    const openParam = searchParams.get('open');
    if (openParam) {
      setOpenConversationId(openParam);
    }
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <ChatsSubnav liveCount={liveCount} />

      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
        layoutGroupId="admin-chats-main-tabs"
        ariaLabel="AI Chats views"
        tabs={[
          {
            id: 'conversations',
            label: 'Conversations',
            icon: <MessageSquareText className="h-4 w-4" />,
          },
          {
            id: 'insights',
            label: 'Insights & Analytics',
            icon: <BarChart3 className="h-4 w-4" />,
          },
          {
            id: 'improvements',
            label: 'Improvements Queue',
            icon: <AlertTriangle className="h-4 w-4" />,
          },
        ]}
      />

      <ErrorBoundary>
        {activeTab === 'conversations' ? (
          <ChatConversationsTable
            onSelectConversation={setOpenConversationId}
            onLiveCountChange={setLiveCount}
            refreshSignal={refreshSignal}
          />
        ) : activeTab === 'insights' ? (
          <ChatInsightsDashboard onOpenConversation={setOpenConversationId} />
        ) : (
          <ChatImprovementsQueue onOpenConversation={setOpenConversationId} />
        )}
      </ErrorBoundary>

      <ChatTranscriptDrawer
        conversationId={openConversationId}
        onClose={() => setOpenConversationId(null)}
        onMutated={() => setRefreshSignal((prev) => prev + 1)}
      />
    </div>
  );
}
