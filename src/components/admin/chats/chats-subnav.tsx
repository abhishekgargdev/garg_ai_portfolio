'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, MessageSquareText, Settings2 } from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

export interface ChatsSubnavProps {
  liveCount?: number;
}

const NAV_ITEMS = [
  {
    href: ADMIN_ROUTES.CHATS,
    label: 'Conversations & Insights',
    icon: MessageSquareText,
    exact: true,
  },
  {
    href: ADMIN_ROUTES.CHATS_KNOWLEDGE,
    label: 'Knowledge & Playground',
    icon: BookOpen,
    exact: false,
  },
  {
    href: ADMIN_ROUTES.CHATS_SETTINGS,
    label: 'Settings & Privacy',
    icon: Settings2,
    exact: false,
  },
] as const;

export function ChatsSubnav({ liveCount = 0 }: ChatsSubnavProps) {
  const pathname = usePathname() || ADMIN_ROUTES.CHATS;

  return (
    <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            AI Portfolio Chats
          </h1>
          {liveCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--status-success)]/30 bg-[var(--status-success-bg)] px-2.5 py-1 text-xs font-medium tabular-nums text-[var(--status-success)]">
              <span className="h-2 w-2 rounded-full bg-[var(--status-success)]" aria-hidden="true" />
              {liveCount} live now
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Inspect visitor transcripts, analytics, custom FAQ knowledge, guardrails, and privacy retention.
        </p>
      </div>

      <nav
        aria-label="Chatbot admin sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-[calc(var(--radius-md)-4px)] px-3.5 py-2 text-xs font-medium transition-colors',
                active
                  ? 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
