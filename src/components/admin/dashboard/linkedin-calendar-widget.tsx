'use client';

import Link from 'next/link';
import { ArrowRight, CalendarDays, Share2 } from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { Button, EmptyState } from '@/components/ui';
import type { UpcomingLinkedInPost } from '@/types/dashboard';

export interface LinkedInCalendarWidgetProps {
  posts: UpcomingLinkedInPost[];
}

function formatScheduledSlot(iso: string): string {
  const dt = new Date(iso);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Displays upcoming LinkedIn posts scheduled in the content calendar.
 */
export function LinkedInCalendarWidget({ posts }: LinkedInCalendarWidgetProps) {
  return (
    <article className="surface-glass flex h-full flex-col rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Upcoming LinkedIn Posts
            </h2>
            <p className="text-xs text-[var(--text-muted)]">Content calendar queue</p>
          </div>
        </div>
        <Link
          href={ADMIN_ROUTES.AI_USAGE}
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap shrink-0"
        >
          <span>Draft with AI</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          icon={<Share2 className="h-5 w-5 text-[var(--text-muted)]" />}
          title="No posts scheduled"
          description="Generate a LinkedIn post from your latest project or article to fill the calendar."
          action={
            <Link href={ADMIN_ROUTES.AI_USAGE}>
              <Button size="sm">Generate post</Button>
            </Link>
          }
          className="py-8"
        />
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {posts.map((post) => (
            <li key={post.id} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span className="truncate">
                  {post.pillar}
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span
                    className={
                      post.status === 'scheduled'
                        ? 'font-medium text-[var(--status-success)]'
                        : 'font-medium text-[var(--status-warning)]'
                    }
                  >
                    {post.status === 'scheduled' ? 'Scheduled' : 'Draft'}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{formatScheduledSlot(post.scheduledFor)}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{post.title}</p>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {post.hook}
              </p>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
