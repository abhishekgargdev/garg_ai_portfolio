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
import { EmptyState } from '@/components/ui';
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
    <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Content Completeness
              </h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {completedCount} of {items.length} checks passing ({pct}%)
              </p>
            </div>
          </div>
        </div>

        {/* Completion Progress Bar */}
        <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-full rounded-full bg-accent-gradient transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <ul className="divide-y divide-[var(--border-subtle)]">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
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
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap"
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
    <article className="surface-glass flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Learning Today</h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {completedToday} of {totalToday} topics completed
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--status-warning)] tabular-nums">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>{learning.streakDays}-day streak</span>
          </div>
        </div>

        {learning.topics.length === 0 ? (
          <EmptyState
            title="No topics queued for today"
            description="Add up to 5 focused engineering study topics to keep your daily streak going."
            className="py-6"
          />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {learning.topics.slice(0, 5).map((topic) => {
              const done = isTopicDone(topic.id, topic.status);
              return (
                <li key={topic.id} className="py-2.5 first:pt-0 last:pb-0">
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
    </article>
  );
}
