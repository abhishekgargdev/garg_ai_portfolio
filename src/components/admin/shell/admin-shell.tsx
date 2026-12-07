'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ChevronRight,
  Command,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { ADMIN_ROUTES, API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { ConnectionHealthBanner } from '@/components/admin/connections';
import { CommandPalette } from '@/components/admin/shell/command-palette';
import {
  ADMIN_NAV_GROUPS,
  getAdminNavItems,
  type AdminNavItem,
} from '@/components/admin/shell/nav-config';
import { NotificationCenter } from '@/components/admin/shell/notification-center';
import { Button, ThemeToggle, useToast } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useAppBadge } from '@/hooks/use-app-badge';
import { clearServiceWorkerCaches } from '@/hooks/use-service-worker';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type { DashboardSummaryData } from '@/types/dashboard';

export interface AdminShellProps {
  adminEmail: string;
  children: ReactNode;
}

function isNavItemActive(item: AdminNavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function formatSegmentLabel(segment: string): string {
  return segment
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function AdminShell({ adminEmail, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const mainContentRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTop = 0;
    }
  }, [pathname]);

  const navItems = useMemo(() => getAdminNavItems(), []);

  const isDashboardRoute = pathname === ADMIN_ROUTES.DASHBOARD;
  const isLinkedinRoute = pathname.startsWith('/admin/linkedin');
  const isQueriesRoute =
    pathname.startsWith('/admin/queries') || pathname.startsWith('/admin/inbox');

  const reviewCountApi = useApi<{ pendingCount: number }>(
    isDashboardRoute || isLinkedinRoute ? `${API_ROUTES.ADMIN_LINKEDIN_REVIEW}?countOnly=1` : null,
    { silentError: true },
  );
  const summaryApi = useApi<DashboardSummaryData>(
    isDashboardRoute || isQueriesRoute ? API_ROUTES.ADMIN_DASHBOARD_SUMMARY : null,
    { silentError: true },
  );

  const pendingReviewCount = reviewCountApi.data?.pendingCount ?? 0;
  const unreadQueriesCount = summaryApi.data?.kpis?.unreadQueriesCount ?? 0;

  useAppBadge(unreadQueriesCount + pendingReviewCount);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    const crumbs: Array<{ label: string; href: string }> = [];
    let acc = '';
    for (const part of parts) {
      acc += `/${part}`;
      const match = navItems.find((item) => item.href === acc);
      crumbs.push({
        label: match ? match.label : part === 'admin' ? 'Admin' : formatSegmentLabel(part),
        href: acc,
      });
    }
    return crumbs;
  }, [pathname, navItems]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await http.post(API_ROUTES.ADMIN_LOGOUT);
      await clearServiceWorkerCaches();
      toast.info('Signed out');
      router.push(ADMIN_ROUTES.LOGIN);
      router.refresh();
    } catch {
      toast.error('Logout failed');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const renderBadge = (item: AdminNavItem) => {
    if (item.badgeKey === 'review' && pendingReviewCount > 0) {
      return (
        <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
          {pendingReviewCount}
        </span>
      );
    }
    if (item.badgeKey === 'queries' && unreadQueriesCount > 0) {
      return (
        <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full border border-teal-500/40 bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-300 tabular-nums">
          {unreadQueriesCount}
        </span>
      );
    }
    return null;
  };

  const renderNavGroups = (onNavigate?: () => void) => (
    <div className="space-y-5">
      {ADMIN_NAV_GROUPS.map((group) => {
        const groupItems = navItems.filter((item) => item.group === group.id);
        return (
          <div key={group.id} className="space-y-1">
            <p className="px-2.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {groupItems.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item, pathname);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                    className={cn(
                      'flex min-h-9 items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                    {renderBadge(item)}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[var(--radius-md)] focus:bg-[var(--bg-surface)] focus:px-4 focus:text-sm focus:font-semibold focus:text-[var(--text-primary)] focus:shadow-[var(--shadow-elevated)]"
      >
        Skip to main content
      </a>

      <div className="flex h-[100dvh] overflow-hidden">
        {/* Desktop Grouped Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex lg:h-full lg:flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4">
            <Link
              href={ADMIN_ROUTES.DASHBOARD}
              className="flex min-w-0 items-center gap-2.5 text-sm font-bold tracking-tight text-[var(--text-primary)]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] accent-gradient-bg text-xs font-bold text-[#050a14]">
                AG
              </span>
              <div className="min-w-0">
                <p className="truncate leading-tight">Abhishek Garg</p>
                <p className="truncate text-[10px] font-medium text-[var(--text-muted)]">
                  Admin Control Panel
                </p>
              </div>
            </Link>
          </div>

          <nav
            aria-label="Admin sidebar navigation"
            className="admin-sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4"
          >
            {renderNavGroups()}
          </nav>

          <div className="shrink-0 border-t border-[var(--border-subtle)] p-3">
            <p className="truncate px-2 pb-2 text-[11px] text-[var(--text-muted)]">{adminEmail}</p>
            <Button
              variant="ghost"
              size="sm"
              isLoading={isLoggingOut}
              onClick={handleLogout}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              className="w-full justify-start"
            >
              Sign out
            </Button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="shrink-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
            <div className="flex h-16 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  aria-label="Toggle admin menu"
                  aria-expanded={mobileMenuOpen}
                  aria-controls="admin-mobile-nav"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-secondary)] lg:hidden cursor-pointer"
                >
                  {mobileMenuOpen ? (
                    <X className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Menu className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>

                <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-xs">
                  {breadcrumbs.map((crumb, index) => {
                    const isLast = index === breadcrumbs.length - 1;
                    return (
                      <span key={crumb.href} className="flex min-w-0 items-center gap-1">
                        {index > 0 && (
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                            aria-hidden="true"
                          />
                        )}
                        {isLast ? (
                          <span className="truncate font-semibold text-[var(--text-primary)]">
                            {crumb.label}
                          </span>
                        ) : (
                          <Link
                            href={crumb.href}
                            className="truncate text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            {crumb.label}
                          </Link>
                        )}
                      </span>
                    );
                  })}
                </nav>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Open quick navigation (Ctrl+K)"
                  className="hidden h-9 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:inline-flex cursor-pointer"
                >
                  <Command className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Jump to…</span>
                  <kbd className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold">
                    ⌘K
                  </kbd>
                </button>

                <Link
                  href={PUBLIC_ROUTES.HOME}
                  className="hidden items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
                >
                  <span>Public Site</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>

                <NotificationCenter />
                <ThemeToggle />
              </div>
            </div>

            {mobileMenuOpen && (
              <div
                id="admin-mobile-nav"
                className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 lg:hidden"
              >
                {renderNavGroups(() => setMobileMenuOpen(false))}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
                  <Button
                    variant="ghost"
                    size="md"
                    isLoading={isLoggingOut}
                    onClick={handleLogout}
                    leftIcon={<LogOut className="h-4 w-4" />}
                    className="w-full justify-start min-h-11"
                  >
                    Sign out ({adminEmail})
                  </Button>
                </div>
              </div>
            )}
          </header>

          <div className="shrink-0">
            <ConnectionHealthBanner />
          </div>

          <main
            ref={mainContentRef}
            id="main-content"
            tabIndex={-1}
            className="admin-sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-5 sm:px-6 focus:outline-none"
          >
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </main>
        </div>
      </div>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
