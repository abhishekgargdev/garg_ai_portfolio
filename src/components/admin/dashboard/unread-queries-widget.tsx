'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Inbox, Reply, Send, X } from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { apiClient } from '@/lib/http';
import { useMutation } from '@/hooks/use-api';
import { Button, EmptyState, Input, Textarea, useToast } from '@/components/ui';
import type { UnreadQuerySummary } from '@/types/dashboard';

export interface UnreadQueriesWidgetProps {
  queries: UnreadQuerySummary[];
  onReplied: () => void;
}

function formatShortTimestamp(iso: string): string {
  const dt = new Date(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Displays the latest 5 unread contact queries with an expandable inline Quick Reply form.
 */
export function UnreadQueriesWidget({ queries, onReplied }: UnreadQueriesWidgetProps) {
  const { toast } = useToast();
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const { trigger: sendReply, isLoading: sending } = useMutation<
    { id: string; emailSent: boolean },
    { id: string; subject: string; message: string }
  >(
    ({ id, subject: replySubject, message: replyMessage }) =>
      apiClient.post(API_ROUTES.ADMIN_QUERY_REPLY(id), {
        subject: replySubject,
        message: replyMessage,
      }),
    {
      silentError: true,
      onSuccess: (res) => {
        toast({
          variant: 'success',
          title: res.emailSent ? 'Reply sent' : 'Marked as replied',
          description: res.emailSent
            ? 'Your email reply has been dispatched.'
            : 'Query status updated (configure SMTP to dispatch emails).',
        });
        setReplyingId(null);
        setSubject('');
        setMessage('');
        onReplied();
      },
      onError: (err) => {
        toast({
          variant: 'error',
          title: 'Could not send reply',
          description: err.message,
        });
      },
    },
  );

  const openQuickReply = (query: UnreadQuerySummary) => {
    if (replyingId === query.id) {
      setReplyingId(null);
      return;
    }
    setReplyingId(query.id);
    setSubject(`Re: ${query.subject} — Abhishek Garg`);
    setMessage(`Hi ${query.name.split(' ')[0]},\n\nThanks for reaching out regarding ${query.subject.toLowerCase()}. `);
  };

  const handleSubmit = async (event: FormEvent, id: string) => {
    event.preventDefault();
    if (message.trim().length < 10) {
      toast({
        variant: 'warning',
        title: 'Reply too short',
        description: 'Write at least 10 characters before sending.',
      });
      return;
    }
    await sendReply({ id, subject: subject.trim(), message: message.trim() });
  };

  return (
    <article className="surface-glass flex h-full flex-col rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Unread Queries</h2>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              Latest {Math.min(5, queries.length)} awaiting response
            </p>
          </div>
        </div>
        <Link
          href={ADMIN_ROUTES.INBOX}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap shrink-0"
        >
          <span>View inbox</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {queries.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-5 w-5 text-[var(--status-success)]" />}
          title="Inbox zero"
          description="No unread portfolio inquiries right now."
          className="py-8"
        />
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {queries.slice(0, 5).map((query) => {
            const isReplying = replyingId === query.id;
            return (
              <li key={query.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">{query.name}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">
                        ·
                      </span>
                      <span className="text-[var(--accent-solid)]">{query.subject}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">
                        ·
                      </span>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {formatShortTimestamp(query.createdAt)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {query.message}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">{query.email}</p>
                  </div>

                  <Button
                    variant={isReplying ? 'ghost' : 'outline'}
                    size="sm"
                    onClick={() => openQuickReply(query)}
                    leftIcon={
                      isReplying ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        <Reply className="h-3.5 w-3.5" />
                      )
                    }
                    className="h-9 shrink-0 px-3"
                  >
                    {isReplying ? 'Cancel' : 'Quick reply'}
                  </Button>
                </div>

                {isReplying && (
                  <form
                    onSubmit={(e) => void handleSubmit(e, query.id)}
                    className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3"
                  >
                    <Input
                      aria-label="Reply subject"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      disabled={sending}
                      placeholder="Subject"
                    />
                    <Textarea
                      aria-label="Reply message"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      disabled={sending}
                      placeholder={`Write your reply to ${query.name}...`}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={sending}
                        onClick={() => setReplyingId(null)}
                      >
                        Discard
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        isLoading={sending}
                        leftIcon={<Send className="h-3.5 w-3.5" />}
                      >
                        Send reply
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
