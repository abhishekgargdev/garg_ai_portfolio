'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, ExternalLink, Keyboard, PenLine, RefreshCw, XCircle } from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  useToast,
} from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { CelebrationReviewItem } from '@/types/celebrations';
import type { ReviewQueueItem, ReviewQueueResponse } from '@/types/linkedin';
import { LinkedinSubnav } from './linkedin-subnav';
import { PostImageBadge } from './post-image-badge';

export function ReviewQueueWorkspace() {
  const toast = useToast();
  const queueApi = useApi<ReviewQueueResponse>(API_ROUTES.ADMIN_LINKEDIN_REVIEW);
  const celebrationReviewApi = useApi<{ items: CelebrationReviewItem[] }>(
    API_ROUTES.ADMIN_CELEBRATIONS_REVIEW,
  );
  const celebrationReviewItems = celebrationReviewApi.data?.items ?? [];
  const items = useMemo(() => queueApi.data?.items ?? [], [queueApi.data?.items]);
  const timezone = queueApi.data?.settings.timezone || 'Asia/Kolkata';

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dateOverrides, setDateOverrides] = useState<Record<string, string>>({});
  const [regenPostId, setRegenPostId] = useState<string | null>(null);
  const [regenInstruction, setRegenInstruction] = useState('');
  const [rejectTarget, setRejectTarget] = useState<ReviewQueueItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedIndex >= items.length && items.length > 0) {
      setSelectedIndex(items.length - 1);
    }
  }, [items.length, selectedIndex]);

  const handleApprove = useCallback(
    async (item: ReviewQueueItem) => {
      const targetDate = dateOverrides[item.post.id] || item.post.scheduledDate || undefined;
      setBusyId(`approve-${item.post.id}`);
      try {
        await http.post(API_ROUTES.ADMIN_LINKEDIN_REVIEW, {
          action: 'approve',
          postId: item.post.id,
          scheduledDate: targetDate,
        });
        toast.success(`Approved & scheduled "${item.post.title}"`);
        await queueApi.mutate();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Approval failed');
      } finally {
        setBusyId(null);
      }
    },
    [dateOverrides, queueApi, toast],
  );

  const handleRegenerate = async (postId: string) => {
    if (regenInstruction.trim().length < 3) {
      toast.error('Enter a brief revision instruction (at least 3 characters).');
      return;
    }
    setBusyId(`regen-${postId}`);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_REVIEW, {
        action: 'regenerate',
        postId,
        instruction: regenInstruction.trim(),
      });
      toast.success('Draft regenerated with your instruction');
      setRegenPostId(null);
      setRegenInstruction('');
      await queueApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Regeneration failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setBusyId(`reject-${rejectTarget.post.id}`);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_REVIEW, {
        action: 'reject',
        postId: rejectTarget.post.id,
        reason: rejectReason.trim(),
      });
      toast.info(`Rejected "${rejectTarget.post.title}"`);
      setRejectTarget(null);
      setRejectReason('');
      await queueApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rejection failed');
    } finally {
      setBusyId(null);
    }
  };

  // Keyboard shortcuts (J/K navigate, A approve, R regenerate, X reject)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (items.length === 0) return;

      const current = items[selectedIndex];
      if (!current) return;

      if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(items.length - 1, prev + 1));
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        void handleApprove(current);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        setRegenPostId(current.post.id);
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        setRejectTarget(current);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleApprove, items, selectedIndex]);

  return (
    <div className="space-y-5">
      <LinkedinSubnav reviewCountOverride={items.length} />

      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            Review Queue ({items.length} awaiting approval)
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Auto-drafted posts from your Content Plan and any autopilot posts held back by safety
            checks.
          </p>
        </div>
        <div className="inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
          <Keyboard className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
          <span>
            <strong className="text-[var(--text-primary)]">J/K</strong> Navigate ·{' '}
            <strong className="text-[var(--text-primary)]">A</strong> Approve ·{' '}
            <strong className="text-[var(--text-primary)]">R</strong> Regenerate ·{' '}
            <strong className="text-[var(--text-primary)]">X</strong> Reject
          </span>
        </div>
      </div>

      {celebrationReviewItems.length > 0 && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <p className="text-xs font-semibold text-amber-200">
                {celebrationReviewItems.length} celebration date
                {celebrationReviewItems.length === 1 ? '' : 's'} need verification before posts can
                publish
              </p>
              <p className="text-xs text-amber-200/80">
                {celebrationReviewItems
                  .slice(0, 3)
                  .map((r) => `${r.day.title} (${r.occurrence.year})`)
                  .join(', ')}
              </p>
            </div>
          </div>
          <Link
            href={ADMIN_ROUTES.CALENDAR_CELEBRATIONS}
            className="inline-flex min-h-9 shrink-0 items-center rounded-[var(--radius-md)] border border-amber-400/50 bg-amber-500/20 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/30"
          >
            Review Celebration Dates
          </Link>
        </div>
      )}

      {queueApi.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : queueApi.error ? (
        <ErrorState
          title="Unable to load Review Queue"
          description={queueApi.error.message}
          onRetry={() => void queueApi.mutate()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-5 w-5" />}
          title="Review Queue is clear"
          description="All auto-drafted posts have been reviewed. Visit Content Plan to trigger new drafts."
          action={
            <Link
              href={ADMIN_ROUTES.LINKEDIN_PLAN}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-4 text-xs font-semibold text-[var(--accent-teal)]"
            >
              Open Content Plan
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((item, idx) => {
            const selected = idx === selectedIndex;
            const dateVal = dateOverrides[item.post.id] ?? item.post.scheduledDate ?? '';
            const isRegenOpen = regenPostId === item.post.id;

            return (
              <article
                key={item.post.id}
                onClick={() => setSelectedIndex(idx)}
                className={cn(
                  'rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] p-4 sm:p-5 transition-colors',
                  selected
                    ? 'border-[var(--border-accent)] ring-1 ring-[var(--border-accent)]'
                    : 'border-[var(--border-subtle)]',
                )}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-[var(--radius-sm)] border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-violet-300">
                        auto draft
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {item.post.postType} · {item.post.language}
                      </span>
                      {item.ruleName && (
                        <span className="text-[var(--accent-teal)]">Rule: {item.ruleName}</span>
                      )}
                      <PostImageBadge post={item.post} />
                    </div>

                    <h2 className="text-base font-semibold text-[var(--text-primary)]">
                      {item.post.title}
                    </h2>

                    {item.post.createdReason && (
                      <p className="text-xs text-[var(--text-muted)]">
                        Why created: <span className="text-[var(--text-secondary)]">{item.post.createdReason}</span>
                      </p>
                    )}

                    {item.post.lastError && (
                      <p className="rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                        Hold note: {item.post.lastError}
                      </p>
                    )}

                    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words">
                      {item.post.body}
                      {item.post.hashtags.length > 0 && (
                        <p className="mt-2 text-xs text-[var(--accent-teal)]">
                          {item.post.hashtags.join(' ')}
                        </p>
                      )}
                    </div>

                    {item.post.linkUrl && (
                      <a
                        href={item.post.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 break-all text-xs font-medium text-[var(--accent-teal)] hover:underline"
                      >
                        <span>Source: {item.post.linkUrl}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    )}

                    {/* Safety Checks Summary */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.safety.checks.map((chk) => (
                        <span
                          key={chk.id}
                          title={chk.detail}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px]',
                            chk.passed
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-300',
                          )}
                        >
                          {chk.passed ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          <span>{chk.label}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Action Column */}
                  <div className="flex w-full flex-col gap-2.5 lg:w-64 lg:shrink-0">
                    <div>
                      <label
                        htmlFor={`review-date-${item.post.id}`}
                        className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                      >
                        Schedule Date ({timezone})
                      </label>
                      <Input
                        id={`review-date-${item.post.id}`}
                        type="date"
                        value={dateVal}
                        onChange={(e) =>
                          setDateOverrides((prev) => ({
                            ...prev,
                            [item.post.id]: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={busyId === `approve-${item.post.id}`}
                      onClick={() => handleApprove(item)}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    >
                      Approve & Schedule
                    </Button>

                    <Link
                      href={`${ADMIN_ROUTES.LINKEDIN}?editPostId=${encodeURIComponent(item.post.id)}`}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-accent)]"
                    >
                      <PenLine className="h-3.5 w-3.5" />
                      <span>Edit in Composer</span>
                    </Link>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setRegenPostId(isRegenOpen ? null : item.post.id);
                        setRegenInstruction('');
                      }}
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                      Regenerate
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setRejectTarget(item)}
                      leftIcon={<XCircle className="h-3.5 w-3.5 text-rose-400" />}
                    >
                      Reject
                    </Button>
                  </div>
                </div>

                {isRegenOpen && (
                  <div className="mt-4 flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3 sm:flex-row">
                    <Input
                      value={regenInstruction}
                      onChange={(e) => setRegenInstruction(e.target.value)}
                      placeholder="Instruction: e.g., Make hook punchier and focus on latency tradeoffs..."
                      className="flex-1"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={busyId === `regen-${item.post.id}`}
                      onClick={() => handleRegenerate(item.post.id)}
                    >
                      Run Rewrite
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => {
          setRejectTarget(null);
          setRejectReason('');
        }}
        isLoading={busyId === `reject-${rejectTarget?.post.id}`}
        onConfirm={handleConfirmReject}
        title="Reject auto-drafted post?"
        description={`"${rejectTarget?.post.title ?? ''}" will be marked rejected and removed from the Review Queue.`}
        confirmLabel="Reject Draft"
        variant="danger"
      />
    </div>
  );
}
