'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Bot,
  CheckCheck,
  Clock,
  FileWarning,
  Inbox,
  ShieldAlert,
} from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES } from '@/constants/routes';
import { DASHBOARD_REFRESH_INTERVAL_MS, type NotificationType } from '@/constants/dashboard';
import { apiClient } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useApi } from '@/hooks/use-api';
import { Button, ListItemSkeleton, useToast } from '@/components/ui';
import type { NotificationRecord, NotificationsResponseData } from '@/types/dashboard';

const TYPE_ICONS: Record<NotificationType, typeof Inbox> = {
  query: Inbox,
  cron: Clock,
  ai: Bot,
  content: FileWarning,
  security: ShieldAlert,
  learning: BookOpen,
};

const SEVERITY_TEXT: Record<NotificationRecord['severity'], string> = {
  info: 'text-[var(--accent-to)]',
  success: 'text-[var(--status-success)]',
  warning: 'text-[var(--status-warning)]',
  error: 'text-[var(--status-danger)]',
};

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60_000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export interface NotificationCenterProps {
  onOpen?: () => void;
}

/**
 * Header Notification Center bell fed by the Notification collection via SWR,
 * with optimistic mark-as-read and mark-all-read actions.
 */
export function NotificationCenter({ onOpen }: NotificationCenterProps) {
  const pathname = usePathname() || '';
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const shouldLoadNotifications = open || pathname === ADMIN_ROUTES.DASHBOARD;

  const { data, error, isLoading, mutate } = useApi<NotificationsResponseData>(
    shouldLoadNotifications ? API_ROUTES.ADMIN_NOTIFICATIONS : null,
    {
      silentError: true,
      refreshInterval: shouldLoadNotifications ? DASHBOARD_REFRESH_INTERVAL_MS : 0,
    },
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const handleSelectNotification = async (item: NotificationRecord) => {
    if (!item.read && data) {
      const optimisticItems = data.items.map((n) =>
        n.id === item.id ? { ...n, read: true } : n,
      );
      const nextUnread = Math.max(0, data.unreadCount - 1);

      void mutate(
        async () => {
          await apiClient.patch(API_ROUTES.ADMIN_NOTIFICATIONS, { id: item.id });
          return { data: { items: optimisticItems, unreadCount: nextUnread }, meta: null };
        },
        {
          optimisticData: {
            data: { items: optimisticItems, unreadCount: nextUnread },
            meta: null,
          },
          rollbackOnError: true,
          revalidate: true,
        },
      );
    }

    setOpen(false);
    if (item.href && item.href.startsWith('/')) {
      router.push(item.href);
    }
  };

  const handleMarkAllRead = async () => {
    if (!data || unreadCount === 0) return;
    setMarkingAll(true);
    const optimisticItems = data.items.map((n) => ({ ...n, read: true }));

    try {
      await mutate(
        async () => {
          await apiClient.patch(API_ROUTES.ADMIN_NOTIFICATIONS, { markAll: true });
          return { data: { items: optimisticItems, unreadCount: 0 }, meta: null };
        },
        {
          optimisticData: {
            data: { items: optimisticItems, unreadCount: 0 },
            meta: null,
          },
          rollbackOnError: true,
          revalidate: true,
        },
      );
      toast({ variant: 'success', title: 'All notifications marked as read' });
    } catch {
      toast({ variant: 'error', title: 'Could not update notifications' });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={panelRef} className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label={
          unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) onOpen?.();
        }}
        className="relative"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-gradient px-1 text-[10px] font-semibold leading-none text-[var(--text-inverse)] tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification center"
          className="surface-glass-strong absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] shadow-[var(--shadow-elevated)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Notifications</p>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {unreadCount} unread
              </span>
            </div>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                isLoading={markingAll}
                onClick={handleMarkAllRead}
                leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
                className="h-7 px-2 text-xs"
              >
                Mark all read
              </Button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {isLoading ? (
              <div className="p-3">
                <ListItemSkeleton rows={3} />
              </div>
            ) : error ? (
              <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
                <AlertTriangle className="h-5 w-5 text-[var(--status-danger)]" />
                <p className="text-xs text-[var(--text-muted)]">
                  Unable to load notifications.
                </p>
                <Button variant="outline" size="sm" onClick={() => void mutate()}>
                  Retry
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-[var(--text-primary)]">All caught up</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  System alerts, inquiries, and cron summaries appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {items.map((item) => {
                  const Icon = TYPE_ICONS[item.type] ?? Bell;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void handleSelectNotification(item)}
                        className={cn(
                          'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)]/70 focus-visible:bg-[var(--bg-elevated)] focus-visible:outline-none cursor-pointer',
                          !item.read && 'bg-[var(--accent-soft)]/35',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]',
                            SEVERITY_TEXT[item.severity],
                          )}
                          aria-hidden="true"
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={cn(
                                'truncate text-xs',
                                item.read
                                  ? 'font-medium text-[var(--text-secondary)]'
                                  : 'font-semibold text-[var(--text-primary)]',
                              )}
                            >
                              {item.title}
                            </p>
                            <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                            {item.message}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
