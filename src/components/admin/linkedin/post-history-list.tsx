'use client';

import { useState } from 'react';
import {
  BarChart3,
  CalendarPlus,
  CheckCircle2,
  Copy,
  ExternalLink,
  PenLine,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { LINKEDIN_POST_STATUSES, type LinkedinPostStatus } from '@/constants/linkedin';
import { Button, ConfirmDialog, EmptyState, Input, Select } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { LinkedinPostRecord } from '@/types/linkedin';
import { PostImageBadge } from './post-image-badge';

export interface PostHistoryListProps {
  posts: LinkedinPostRecord[];
  connected: boolean;
  onEdit: (post: LinkedinPostRecord) => void;
  onDuplicate: (postId: string) => Promise<void>;
  onDelete: (postId: string) => Promise<void>;
  onPublishNow: (postId: string) => Promise<void>;
  onToggleApprove: (post: LinkedinPostRecord) => Promise<void>;
  onUndoLastPosted: (postId: string) => Promise<void>;
  onOpenBulkSchedule: (postIds: string[]) => void;
  onSaveMetrics: (
    postId: string,
    metrics: { impressions: number; reactions: number; comments: number; reposts: number },
  ) => Promise<void>;
}

const STATUS_CHIP: Record<LinkedinPostStatus, string> = {
  idea: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  draft: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  auto_draft: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  approved: 'bg-teal-500/15 text-teal-300 border-teal-500/40',
  scheduled: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  publishing: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  posted: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  blocked: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  failed: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  skipped: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/40',
  rejected: 'bg-rose-900/20 text-rose-300 border-rose-500/30',
};

export function PostHistoryList({
  posts,
  connected,
  onEdit,
  onDuplicate,
  onDelete,
  onPublishNow,
  onToggleApprove,
  onUndoLastPosted,
  onOpenBulkSchedule,
  onSaveMetrics,
}: PostHistoryListProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | LinkedinPostStatus>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<LinkedinPostRecord | null>(null);
  const [publishTarget, setPublishTarget] = useState<LinkedinPostRecord | null>(null);
  const [undoTarget, setUndoTarget] = useState<LinkedinPostRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingMetricsId, setEditingMetricsId] = useState<string | null>(null);
  const [metricDraft, setMetricDraft] = useState({
    impressions: 0,
    reactions: 0,
    comments: 0,
    reposts: 0,
  });

  const filtered = posts.filter((p) => (statusFilter === 'all' ? true : p.status === statusFilter));
  const lastPosted = posts.find((p) => p.status === 'posted') ?? null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const openMetrics = (post: LinkedinPostRecord) => {
    setEditingMetricsId(post.id);
    setMetricDraft({
      impressions: post.results?.impressions ?? post.impressions,
      reactions: post.results?.reactions ?? post.reactions,
      comments: post.results?.comments ?? post.comments,
      reposts: post.results?.reposts ?? 0,
    });
  };

  const commitMetrics = async (postId: string) => {
    setBusyId(postId);
    try {
      await onSaveMetrics(postId, metricDraft);
      setEditingMetricsId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Posts Queue & Publishing History
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Select drafts to bulk-schedule, manage scheduled items, undo last posted, or log stats
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onOpenBulkSchedule(selectedIds);
                setSelectedIds([]);
              }}
              leftIcon={<CalendarPlus className="h-4 w-4" />}
            >
              Bulk Schedule ({selectedIds.length})
            </Button>
          )}
          {lastPosted && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setUndoTarget(lastPosted)}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Undo Last Posted
            </Button>
          )}
          <div className="w-48">
            <Select
              aria-label="Filter posts by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | LinkedinPostStatus)}
            >
              <option value="all">All statuses ({posts.length})</option>
              {LINKEDIN_POST_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st} ({posts.filter((p) => p.status === st).length})
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No posts in this view"
          description="Generate a draft in the Composer tab or switch the status filter."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((post) => {
            const isMetricsOpen = editingMetricsId === post.id;
            const canSelect = post.status !== 'posted' && post.status !== 'publishing';
            const checked = selectedIds.includes(post.id);
            const postUrl = post.linkedinUrl || post.postedUrl;
            const errorText = post.lastError || post.error;
            const publishedTs = post.publishedAt || post.postedAt;

            return (
              <article
                key={post.id}
                className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {canSelect && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(post.id)}
                        aria-label={`Select ${post.title} for bulk scheduling`}
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-teal)] cursor-pointer"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
                            STATUS_CHIP[post.status],
                          )}
                        >
                          {post.status.replace('_', ' ')}
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">
                          {post.postType} · {post.language}
                        </span>
                        {post.autopilot && (
                          <span className="rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-teal)]">
                            Autopilot
                          </span>
                        )}
                        <PostImageBadge post={post} />
                        {post.approved && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Approved{post.approvedBy ? ` (${post.approvedBy})` : ''}
                          </span>
                        )}
                        {post.scheduledDate && post.status === 'scheduled' && (
                          <span className="text-xs text-amber-300">
                            Scheduled: {post.scheduledDate}
                            {post.preferredTime ? ` · ${post.preferredTime}` : ''}
                          </span>
                        )}
                        {publishedTs && (
                          <span className="text-xs text-[var(--text-muted)]">
                            Posted: {new Date(publishedTs).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {post.title}
                      </h3>
                      <p className="line-clamp-2 text-xs text-[var(--text-secondary)] whitespace-pre-line">
                        {post.body}
                      </p>

                      {errorText && (
                        <p className="rounded-[var(--radius-sm)] border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                          {post.attempts > 0 ? `[Attempt ${post.attempts}] ` : ''}
                          {errorText}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--text-muted)]">
                        <span>Impressions: {(post.results?.impressions ?? post.impressions).toLocaleString()}</span>
                        <span>Reactions: {(post.results?.reactions ?? post.reactions).toLocaleString()}</span>
                        <span>Comments: {(post.results?.comments ?? post.comments).toLocaleString()}</span>
                        <span>Reposts: {(post.results?.reposts ?? 0).toLocaleString()}</span>
                        {postUrl && (
                          <a
                            href={postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--accent-teal)] hover:underline"
                          >
                            <span>View on LinkedIn</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onEdit(post)}
                      leftIcon={<PenLine className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                    {post.status !== 'posted' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        isLoading={busyId === `approve-${post.id}`}
                        onClick={async () => {
                          setBusyId(`approve-${post.id}`);
                          try {
                            await onToggleApprove(post);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        {post.approved ? 'Unapprove' : 'Approve'}
                      </Button>
                    )}
                    {post.status !== 'posted' && connected && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setPublishTarget(post)}
                        leftIcon={<Send className="h-3.5 w-3.5" />}
                      >
                        Post Now
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openMetrics(post)}
                      leftIcon={<BarChart3 className="h-3.5 w-3.5" />}
                    >
                      Metrics
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={busyId === `dup-${post.id}`}
                      onClick={async () => {
                        setBusyId(`dup-${post.id}`);
                        try {
                          await onDuplicate(post.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      leftIcon={<Copy className="h-3.5 w-3.5" />}
                    >
                      Duplicate
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(post)}
                      aria-label={`Delete ${post.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>

                {isMetricsOpen && (
                  <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-[var(--border-subtle)] pt-3">
                    <div className="w-28">
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                        Impressions
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={metricDraft.impressions}
                        onChange={(e) =>
                          setMetricDraft((prev) => ({
                            ...prev,
                            impressions: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="w-24">
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                        Reactions
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={metricDraft.reactions}
                        onChange={(e) =>
                          setMetricDraft((prev) => ({
                            ...prev,
                            reactions: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="w-24">
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                        Comments
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={metricDraft.comments}
                        onChange={(e) =>
                          setMetricDraft((prev) => ({
                            ...prev,
                            comments: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="w-24">
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                        Reposts
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={metricDraft.reposts}
                        onChange={(e) =>
                          setMetricDraft((prev) => ({
                            ...prev,
                            reposts: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={busyId === post.id}
                      onClick={() => commitMetrics(post.id)}
                    >
                      Save Stats
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingMetricsId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        isLoading={busyId === `pub-${publishTarget?.id}`}
        onConfirm={async () => {
          if (!publishTarget) return;
          setBusyId(`pub-${publishTarget.id}`);
          try {
            await onPublishNow(publishTarget.id);
            setPublishTarget(null);
          } finally {
            setBusyId(null);
          }
        }}
        title="Publish post to LinkedIn now?"
        description={`This immediately publishes "${publishTarget?.title ?? ''}" to your LinkedIn feed.`}
        confirmLabel="Publish Now"
      />

      <ConfirmDialog
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        isLoading={busyId === `undo-${undoTarget?.id}`}
        onConfirm={async () => {
          if (!undoTarget) return;
          setBusyId(`undo-${undoTarget.id}`);
          try {
            await onUndoLastPosted(undoTarget.id);
            setUndoTarget(null);
          } finally {
            setBusyId(null);
          }
        }}
        title="Undo last posted LinkedIn update?"
        description={`Attempts to delete "${undoTarget?.title ?? ''}" via LinkedIn API. If LinkedIn scopes disallow API deletion, you will receive a direct link to delete it manually.`}
        confirmLabel="Attempt Delete"
        variant="danger"
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        isLoading={busyId === `del-${deleteTarget?.id}`}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusyId(`del-${deleteTarget.id}`);
          try {
            await onDelete(deleteTarget.id);
            setDeleteTarget(null);
          } finally {
            setBusyId(null);
          }
        }}
        title="Delete LinkedIn post?"
        description={`This permanently deletes "${deleteTarget?.title ?? ''}" from LinkedIn Studio.`}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
