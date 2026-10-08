'use client';

import Link from 'next/link';
import {
  FileDown,
  FilePenLine,
  FolderPlus,
  MessageSquareReply,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { ANALYTICS_RANGES, type AnalyticsRange } from '@/constants/dashboard';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

export interface DashboardGreetingProps {
  adminName: string;
  range: AnalyticsRange;
  onRangeChange: (nextRange: AnalyticsRange) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  lastUpdatedIso?: string;
}

function getGreetingPhrase(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const QUICK_ACTIONS = [
  {
    id: 'add-project',
    label: 'Add project',
    href: ADMIN_ROUTES.SECTION('projects'),
    icon: FolderPlus,
    primary: true,
    external: false,
  },
  {
    id: 'write-article',
    label: 'Write article',
    href: ADMIN_ROUTES.SECTION('articles'),
    icon: FilePenLine,
    primary: false,
    external: false,
  },
  {
    id: 'generate-linkedin',
    label: 'Generate LinkedIn post',
    href: ADMIN_ROUTES.AI_USAGE,
    icon: Share2,
    primary: false,
    external: false,
  },
  {
    id: 'reply-queries',
    label: 'Reply to queries',
    href: ADMIN_ROUTES.INBOX,
    icon: MessageSquareReply,
    primary: false,
    external: false,
  },
  {
    id: 'generate-resume',
    label: 'Generate resume',
    href: `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?source=admin-dashboard`,
    icon: FileDown,
    primary: false,
    external: true,
  },
] as const;

/**
 * Top greeting banner with formatted live date, analytics range selector,
 * manual SWR refresh trigger, and 5 one-click quick actions.
 */
export function DashboardGreeting({
  adminName,
  range,
  onRangeChange,
  onRefresh,
  isRefreshing,
  lastUpdatedIso,
}: DashboardGreetingProps) {
  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const lastUpdatedLabel = lastUpdatedIso
    ? new Date(lastUpdatedIso).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {formattedDate}
            {lastUpdatedLabel && (
              <>
                <span aria-hidden="true" className="mx-1.5">
                  ·
                </span>
                <span className="tabular-nums">Updated {lastUpdatedLabel}</span>
              </>
            )}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {getGreetingPhrase(now)},{' '}
            <span className="text-accent-gradient">{adminName}</span>
          </h1>
        </div>

        {/* Analytics Range Switcher & Manual Refresh */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Analytics time range"
            className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
          >
            {ANALYTICS_RANGES.map((option) => {
              const active = option === range;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onRangeChange(option)}
                  aria-pressed={active}
                  className={cn(
                    'h-8 rounded-[var(--radius-sm)] px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {option.toUpperCase()}
                </button>
              );
            })}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            isLoading={isRefreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="h-10"
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div
        aria-label="Quick actions"
        className="flex flex-wrap items-center gap-2.5 border-y border-[var(--border-subtle)] py-3.5"
      >
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          if (action.external) {
            return (
              <a
                key={action.id}
                href={action.href}
                download
                className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:bg-[var(--bg-elevated)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
              >
                <Icon className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
                <span>{action.label}</span>
              </a>
            );
          }

          return (
            <Link
              key={action.id}
              href={action.href}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-[var(--radius-md)] px-3.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                action.primary
                  ? 'bg-accent-gradient text-[var(--text-inverse)] shadow-[var(--shadow-sm)] hover:brightness-110'
                  : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-accent)] hover:bg-[var(--bg-elevated)]',
              )}
            >
              <Icon
                className={cn(
                  'h-3.5 w-3.5',
                  action.primary ? 'text-[var(--text-inverse)]' : 'text-[var(--accent-solid)]',
                )}
                aria-hidden="true"
              />
              <span>{action.label}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
