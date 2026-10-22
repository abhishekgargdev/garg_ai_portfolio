'use client';

import { useState } from 'react';
import { ShieldAlert, Sliders } from 'lucide-react';
import { ErrorBoundary, Tabs } from '@/components/ui';
import { ChatsSubnav } from '@/components/admin/chats/chats-subnav';
import { ChatPrivacyTools } from '@/components/admin/chats/chat-privacy-tools';
import { ChatSettingsForm } from '@/components/admin/chats/chat-settings-form';

export function ChatsSettingsClient() {
  const [activeTab, setActiveTab] = useState<'settings' | 'privacy'>('settings');

  return (
    <div className="space-y-6">
      <ChatsSubnav />

      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'settings' | 'privacy')}
        layoutGroupId="admin-chats-settings-tabs"
        ariaLabel="Chatbot settings views"
        tabs={[
          {
            id: 'settings',
            label: 'Bot Configuration & Guardrails',
            icon: <Sliders className="h-4 w-4" />,
          },
          {
            id: 'privacy',
            label: 'Privacy, Retention & Blocked',
            icon: <ShieldAlert className="h-4 w-4" />,
          },
        ]}
      />

      <ErrorBoundary>
        {activeTab === 'settings' ? <ChatSettingsForm /> : <ChatPrivacyTools />}
      </ErrorBoundary>
    </div>
  );
}
