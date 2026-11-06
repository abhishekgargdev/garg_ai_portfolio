'use client';

import { useMemo, useState, type DragEvent } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, Info } from 'lucide-react';
import { Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { LinkedinPostRecord } from '@/types/linkedin';

export interface ContentCalendarProps {
  posts: LinkedinPostRecord[];
  timezone?: string;
  quietDates?: string[];
  onReschedule: (postId: string, newDateKey: string) => Promise<void>;
  onSelectPost: (post: LinkedinPostRecord) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_BADGE: Record<LinkedinPostRecord['status'], string> = {
  idea: 'border-slate-500/30 bg-slate-500/15 text-slate-300',
  draft: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
  auto_draft: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
  approved: 'border-teal-500/40 bg-teal-500/15 text-teal-300',
  scheduled: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  publishing: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  posted: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  blocked: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  failed: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  skipped: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
  rejected: 'border-rose-500/30 bg-rose-900/20 text-rose-300',
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ContentCalendar({
  posts,
  timezone = 'Asia/Kolkata',
  quietDates = [],
  onReschedule,
  onSelectPost,
}: ContentCalendarProps) {
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);
  const quietSet = useMemo(() => new Set(quietDates), [quietDates]);

  const days = useMemo(() => {
    const result: Date[] = [];
    if (viewMode === 'month') {
      const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const startOffset = firstOfMonth.getDay();
      const startDate = new Date(firstOfMonth);
      startDate.setDate(firstOfMonth.getDate() - startOffset);
      for (let i = 0; i < 42; i++) {
        const d = new Date(startDate);
        d.setDate(startDate.getDate() + i);
        result.push(d);
      }
    } else {
      const startOfWeek = new Date(cursor);
      startOfWeek.setDate(cursor.getDate() - cursor.getDay());
      for (let i = 0; i < 7; i++) {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        result.push(d);
      }
    }
    return result;
  }, [cursor, viewMode]);

  const postsByDay = useMemo(() => {
    const map = new Map<string, LinkedinPostRecord[]>();
    for (const post of posts) {
      if (post.status === 'rejected') continue;
      let key = post.scheduledDate || '';
      if (!key) {
        const iso = post.scheduledFor || post.publishedAt || post.postedAt;
        if (!iso) continue;
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) continue;
        key = toDateKey(d);
      }
      const list = map.get(key) ?? [];
      list.push(post);
      map.set(key, list);
    }
    return map;
  }, [posts]);

  const unscheduled = useMemo(
    () =>
      posts.filter(
        (p) =>
          !p.scheduledDate &&
          !p.scheduledFor &&
          !p.publishedAt &&
          !p.postedAt &&
          p.status !== 'rejected' &&
          p.status !== 'skipped',
      ),
    [posts],
  );

  const shiftRange = (direction: -1 | 1) => {
    const next = new Date(cursor);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + direction);
    } else {
      next.setDate(next.getDate() + direction * 7);
    }
    setCursor(next);
  };

  const handleDropOnDay = async (e: DragEvent<HTMLDivElement>, targetDate: Date) => {
    e.preventDefault();
    setDragOverDay(null);
    const postId = e.dataTransfer.getData('text/plain') || draggedPostId;
    setDraggedPostId(null);
    if (!postId) return;

    await onReschedule(postId, toDateKey(targetDate));
  };

  const todayKey = toDateKey(new Date());
  const headingLabel = cursor.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <CalendarIcon className="h-4 w-4 text-[var(--accent-teal)]" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{headingLabel}</h2>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => shiftRange(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setCursor(new Date())}>
              Today
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => shiftRange(1)}
              aria-label="Next period"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={cn(
              'min-h-9 rounded-[var(--radius-sm)] px-3 text-xs font-medium cursor-pointer',
              viewMode === 'month'
                ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'text-[var(--text-muted)]',
            )}
          >
            Month
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={cn(
              'min-h-9 rounded-[var(--radius-sm)] px-3 text-xs font-medium cursor-pointer',
              viewMode === 'week'
                ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'text-[var(--text-muted)]',
            )}
          >
            Week
          </button>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
        <p>
          Drag any unposted card onto a calendar day to reschedule it in{' '}
          <strong className="text-[var(--text-primary)]">{timezone}</strong>. A single daily Vercel
          cron (<code className="text-[var(--text-primary)]">30 3 * * *</code> · 09:00 AM IST)
          publishes due scheduled posts, generates upcoming plan drafts, and runs housekeeping.
        </p>
      </div>

      {unscheduled.length > 0 && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <p className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
            Unscheduled Drafts & Auto-Drafts (drag onto any day below to schedule)
          </p>
          <div className="flex flex-wrap gap-2">
            {unscheduled.map((post) => (
              <div
                key={post.id}
                draggable
                onDragStart={(e) => {
                  setDraggedPostId(post.id);
                  e.dataTransfer.setData('text/plain', post.id);
                }}
                onClick={() => onSelectPost(post)}
                className={cn(
                  'cursor-grab rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-xs font-medium active:cursor-grabbing',
                  STATUS_BADGE[post.status],
                )}
              >
                {post.title}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="px-2.5 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {days.map((day) => {
              const key = toDateKey(day);
              const dayPosts = postsByDay.get(key) ?? [];
              const isCurrentMonth = day.getMonth() === cursor.getMonth();
              const isToday = key === todayKey;
              const isQuiet = quietSet.has(key);
              const isDragTarget = dragOverDay === key;

              return (
                <div
                  key={key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverDay(key);
                  }}
                  onDragLeave={() => setDragOverDay((prev) => (prev === key ? null : prev))}
                  onDrop={(e) => handleDropOnDay(e, day)}
                  className={cn(
                    'border-b border-r border-[var(--border-subtle)] p-2 transition-colors',
                    viewMode === 'week' ? 'min-h-[220px]' : 'min-h-[112px]',
                    !isCurrentMonth && viewMode === 'month' && 'bg-[var(--bg-canvas)]/40 opacity-60',
                    isQuiet && 'bg-amber-500/5',
                    isDragTarget && 'bg-[var(--accent-soft)] ring-1 ring-inset ring-[var(--accent-teal)]',
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                        isToday
                          ? 'accent-gradient-bg font-bold text-[#050a14]'
                          : 'text-[var(--text-secondary)]',
                      )}
                    >
                      {day.getDate()}
                    </span>
                    <div className="flex items-center gap-1">
                      {isQuiet && (
                        <span className="text-[9px] font-semibold uppercase text-amber-400">
                          Quiet
                        </span>
                      )}
                      {dayPosts.length > 0 && (
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {dayPosts.length}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {dayPosts.map((post) => (
                      <div
                        key={post.id}
                        draggable={post.status !== 'posted'}
                        onDragStart={(e) => {
                          setDraggedPostId(post.id);
                          e.dataTransfer.setData('text/plain', post.id);
                        }}
                        onClick={() => onSelectPost(post)}
                        title={`${post.title} (${post.status})`}
                        className={cn(
                          'rounded-[var(--radius-sm)] border px-2 py-1 text-[11px] leading-tight transition-opacity hover:opacity-90',
                          post.status !== 'posted'
                            ? 'cursor-grab active:cursor-grabbing'
                            : 'cursor-pointer',
                          STATUS_BADGE[post.status],
                        )}
                      >
                        <p className="truncate font-medium">{post.title}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[10px] opacity-80">
                          <Clock className="h-2.5 w-2.5" />
                          <span>{post.preferredTime || '09:00'}</span>
                          <span>· {post.status.replace('_', ' ')}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
