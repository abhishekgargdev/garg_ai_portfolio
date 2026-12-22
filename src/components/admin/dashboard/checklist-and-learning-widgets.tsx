'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Flame,
} from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { Badge, Button, EmptyState } from '@/components/ui';
import type { ContentChecklistItem, LearningTodaySummary } from '@/types/dashboard';

export interface ContentChecklistWidgetProps {
  items: ContentChecklistItem[];
}

export interface LearningTodayWidgetProps {
  learning: LearningTodaySummary;
}

/**
 * Surfaces actionable content completeness signals (missing About metrics,
 * missing project demo videos, resume older than 30 days, pending drafts).
 */
export function ContentChecklistWidget({ items }: ContentChecklistWidgetProps) {
  const completedCount = items.filter((item) => item.completed).length;
  const pct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 100;

  return (
    <article className="surface-glass flex h-full flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                Content Completeness
              </h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {completedCount} of {items.length} checks passing
              </p>
            </div>
          </div>

          <Badge variant={pct === 100 ? 'success' : pct >= 70 ? 'accent' : 'warning'}>
            {pct}%
          </Badge>
        </div>

        {/* Completion Progress Bar */}
        <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-full rounded-full bg-accent-gradient transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {item.completed ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {item.detail}
                  </p>
                </div>
              </div>

              <Link
                href={item.href}
                className="inline-flex shrink-0 items-center gap-1 self-start rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-solid)] whitespace-nowrap transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)] sm:self-center"
              >
                <span>{item.actionLabel}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/**
 * Displays today's 5 focused learning topics along with active daily streak and interactive check-off.
 */
export function LearningTodayWidget({ learning }: LearningTodayWidgetProps) {
  const [completedOverrides, setCompletedOverrides] = useState<Record<string, boolean>>({});

  const isTopicDone = (id: string, defaultStatus: string) => {
    if (id in completedOverrides) {
      return completedOverrides[id];
    }
    return defaultStatus === 'done';
  };

  const toggleTopic = (id: string, currentDone: boolean) => {
    setCompletedOverrides((prev) => ({
      ...prev,
      [id]: !currentDone,
    }));
  };

  const completedToday = learning.topics.filter((t) => isTopicDone(t.id, t.status)).length;
  const totalToday = learning.topics.length;

  return (
    <article className="surface-glass flex h-full flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                Learning Today
              </h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {completedToday} of {totalToday} topics completed
              </p>
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--status-warning)]/25 bg-[var(--status-warning)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--status-warning)] tabular-nums whitespace-nowrap">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{learning.streakDays}-day streak</span>
          </div>
        </div>

        {learning.topics.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5 text-[var(--text-muted)]" />}
            title="No topics queued for today"
            description="Add up to 5 focused engineering study topics to keep your daily streak going."
            action={
              <Link href={ADMIN_ROUTES.LEARNING}>
                <Button size="sm">Queue study topics</Button>
              </Link>
            }
            className="py-6"
          />
        ) : (
          <ul className="space-y-2">
            {learning.topics.slice(0, 5).map((topic) => {
              const done = isTopicDone(topic.id, topic.status);
              return (
                <li
                  key={topic.id}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleTopic(topic.id, done)}
                    aria-pressed={done}
                    className="group flex w-full items-start gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] rounded-[var(--radius-sm)]"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                        done
                          ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)] text-[var(--text-inverse)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] group-hover:border-[var(--accent-solid)]'
                      }`}
                    >
                      {done && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-medium leading-snug transition-colors ${
                          done
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {topic.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                        {topic.category}
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        {topic.estimatedMinutes} min
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Link
        href={ADMIN_ROUTES.LEARNING}
        className="inline-flex min-h-10 items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-xs font-medium text-[var(--accent-solid)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)]"
      >
        <span>Open Learning Coach</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </article>
  );
}
