'use client';

import { useState } from 'react';
import { BookPlus, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { formatShortDate } from '@/lib/utils';
import { useApi } from '@/hooks';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Select,
  TableSkeleton,
  useToast,
} from '@/components/ui';
import { ChatFaqDraftModal } from '@/components/admin/chats/chat-faq-draft-modal';
import type { ChatbotImprovementItem } from '@/types/chatbot';

export interface ChatImprovementsQueueProps {
  onOpenConversation?: (id: string) => void;
}

export function ChatImprovementsQueue({ onOpenConversation }: ChatImprovementsQueueProps) {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [faqModal, setFaqModal] = useState<{
    open: boolean;
    question: string;
    wrongAnswer: string;
    improvementId: string;
  } | null>(null);

  const qs = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
  const { data, error, isLoading, mutate } = useApi<{ items: ChatbotImprovementItem[] }>(
    `${API_ROUTES.ADMIN_CHATS_IMPROVEMENTS}${qs}`,
  );

  const toggleStatus = async (id: string, nextStatus: 'open' | 'resolved') => {
    setBusyId(id);
    try {
      await apiClient.patch(API_ROUTES.ADMIN_CHATS_IMPROVEMENTS, { id, status: nextStatus });
      toast({
        title: nextStatus === 'resolved' ? 'Marked resolved' : 'Reopened item',
        variant: 'success',
      });
      await mutate();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Answer Improvements Queue
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Answers marked wrong during transcript review. Turn them into verified FAQs to fix permanently.
          </p>
        </div>
        <Select
          aria-label="Filter improvements"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'resolved')}
          className="w-40"
          options={[
            { value: 'open', label: 'Open items' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'all', label: 'All items' },
          ]}
        />
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : error ? (
        <ErrorState
          title="Unable to load improvements queue"
          description={error.message}
          onRetry={() => void mutate()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No items in the improvements queue"
          description="When you mark an assistant reply as wrong inside any transcript, it will appear here for follow-up."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.status === 'open' ? 'warning' : 'success'}>
                      {item.status}
                    </Badge>
                    <span className="text-xs tabular-nums text-[var(--text-muted)]">
                      Logged {formatShortDate(item.createdAt)}
                    </span>
                    {onOpenConversation ? (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(item.conversationId)}
                        className="text-xs text-[var(--accent-solid)] hover:underline cursor-pointer"
                      >
                        Open transcript
                      </button>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Visitor Question
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-[var(--text-primary)] break-words">
                      {item.visitorQuestion}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Flagged Assistant Reply
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)] break-words">
                      {item.wrongAnswer}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setFaqModal({
                        open: true,
                        question: item.visitorQuestion,
                        wrongAnswer: item.wrongAnswer,
                        improvementId: item.id,
                      })
                    }
                    leftIcon={<BookPlus className="h-3.5 w-3.5" />}
                  >
                    Create FAQ
                  </Button>
                  {item.status === 'open' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      isLoading={busyId === item.id}
                      onClick={() => void toggleStatus(item.id, 'resolved')}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    >
                      Resolve
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      isLoading={busyId === item.id}
                      onClick={() => void toggleStatus(item.id, 'open')}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    >
                      Reopen
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {faqModal ? (
        <ChatFaqDraftModal
          open={faqModal.open}
          onClose={() => setFaqModal(null)}
          initialQuestion={faqModal.question}
          wrongAnswer={faqModal.wrongAnswer}
          onSaved={() => {
            void toggleStatus(faqModal.improvementId, 'resolved');
          }}
        />
      ) : null}
    </div>
  );
}
