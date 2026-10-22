'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { BookPlus, HelpCircle } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks';
import {
  Button,
  Card,
  CardSkeleton,
  ChartSkeleton,
  EmptyState,
  ErrorState,
  Select,
} from '@/components/ui';
import { ChatFaqDraftModal } from '@/components/admin/chats/chat-faq-draft-modal';
import type { AdminChatInsightsResponse } from '@/types/chatbot';

const DynamicChatInsightsCharts = dynamic(
  () =>
    import('@/components/admin/chats/chat-insights-charts').then(
      (mod) => mod.ChatInsightsCharts,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
    ),
  },
);

export interface ChatInsightsDashboardProps {
  onOpenConversation?: (id: string) => void;
}

export function ChatInsightsDashboard({ onOpenConversation }: ChatInsightsDashboardProps) {
  const [days, setDays] = useState('30');
  const [faqDraftQuestion, setFaqDraftQuestion] = useState<string | null>(null);

  const { data, error, isLoading, mutate } = useApi<AdminChatInsightsResponse>(
    `${API_ROUTES.ADMIN_CHATS_INSIGHTS}?days=${days}`,
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load chat insights"
        description={error?.message ?? 'Analytics unavailable right now.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const kpiCards = [
    { label: 'Conversations', value: data.kpis.conversations.toLocaleString(), sub: `Last ${data.days} days` },
    { label: 'Total Messages', value: data.kpis.messages.toLocaleString(), sub: `Avg ${data.kpis.avgMessagesPerChat} / chat` },
    { label: 'Queries Generated', value: data.kpis.queriesGenerated.toLocaleString(), sub: 'From in-chat flow' },
    {
      label: 'Helpfulness Rate',
      value: data.kpis.helpfulnessRate !== null ? `${data.kpis.helpfulnessRate}%` : '—',
      sub: `${data.kpis.thumbsUp} up · ${data.kpis.thumbsDown} down`,
    },
    { label: 'Unanswered Rate', value: `${data.kpis.unansweredRate}%`, sub: 'Missing portfolio facts' },
    { label: 'Avg Response Time', value: `${data.kpis.avgLatencyMs}ms`, sub: 'Assistant latency' },
    {
      label: 'AI Cost Proxy',
      value: `$${data.kpis.estimatedCostUsd.toFixed(4)}`,
      sub: `${data.kpis.totalTokens.toLocaleString()} total tokens`,
    },
    { label: 'Flagged Chats', value: data.kpis.flaggedCount.toLocaleString(), sub: 'Injection / manual flags' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Chatbot Performance &amp; Analytics
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Weekly summary digests are emailed every Monday via the daily cron job.
          </p>
        </div>
        <Select
          aria-label="Analytics time range"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="w-40"
          options={[
            { value: '7', label: 'Last 7 days' },
            { value: '30', label: 'Last 30 days' },
            { value: '90', label: 'Last 90 days' },
          ]}
        />
      </div>

      {/* 8 KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((kpi) => (
          <Card key={kpi.label} className="p-4">
            <div className="text-xs font-medium text-[var(--text-muted)]">{kpi.label}</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {kpi.value}
            </div>
            <div className="mt-1 text-xs tabular-nums text-[var(--text-secondary)]">{kpi.sub}</div>
          </Card>
        ))}
      </div>

      {/* Dynamically imported Recharts */}
      <DynamicChatInsightsCharts insights={data} />

      {/* Top Unanswered Questions */}
      <Card className="p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Top Unanswered Questions
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Convert recurring gaps into verified FAQ entries in one click.
          </p>
        </div>

        {data.topUnanswered.length === 0 ? (
          <EmptyState
            icon={<HelpCircle className="h-5 w-5" />}
            title="No unanswered questions in this period"
            description="Every visitor question was answered from your published portfolio records and FAQs."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.topUnanswered.map((item) => (
              <div
                key={`${item.latestConversationId}-${item.question}`}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text-primary)] break-words">
                    {item.question}
                  </p>
                  <div className="mt-0.5 flex items-center gap-3 text-xs tabular-nums text-[var(--text-muted)]">
                    <span>Asked {item.count} time{item.count === 1 ? '' : 's'}</span>
                    {onOpenConversation ? (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(item.latestConversationId)}
                        className="text-[var(--accent-solid)] hover:underline cursor-pointer"
                      >
                        Inspect transcript
                      </button>
                    ) : null}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setFaqDraftQuestion(item.question)}
                  leftIcon={<BookPlus className="h-3.5 w-3.5" />}
                >
                  Create FAQ answer
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ChatFaqDraftModal
        open={Boolean(faqDraftQuestion)}
        onClose={() => setFaqDraftQuestion(null)}
        initialQuestion={faqDraftQuestion ?? ''}
        onSaved={() => void mutate()}
      />
    </div>
  );
}
