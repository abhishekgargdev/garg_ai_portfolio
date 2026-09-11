'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { LayoutGrid, Search } from 'lucide-react';
import { ThemeToggle } from '@/components/ui';
import { usePriorityNav } from '@/hooks/use-priority-nav';
import { cn } from '@/lib/utils';
import type { NavigationConfig, ResolvedNavItem } from '@/types/navigation';
import { MoreMenu } from './more-menu';
import { PriorityLinks } from './priority-links';

interface ClassicNavbarProps {
  siteName: string;
  config: NavigationConfig;
  items: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  scrolled: boolean;
  megaOpen: boolean;
  reducedMotion: boolean;
  menuTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onToggleMega: () => void;
  onOpenCommandPalette: () => void;
  onNavigateItem: (item: ResolvedNavItem) => void;
  onCtaClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * Full-width sticky classic navbar fallback when `navigation.navStyle === 'classic'`.
 * Reuses PriorityLinks, MoreMenu, MegaMenu trigger, and CommandPalette search button.
 */
export function ClassicNavbar({
  siteName,
  config,
  items,
  activeKey,
  isHome,
  scrolled,
  megaOpen,
  reducedMotion,
  menuTriggerRef,
  onToggleMega,
  onOpenCommandPalette,
  onNavigateItem,
  onCtaClick,
}: ClassicNavbarProps) {
  const { containerRef, measureRef, primaryItems, overflowItems } = usePriorityNav(items, {
    maxPrimaryItems: config.maxPrimaryItems,
    moreButtonWidth: 78,
    gapPx: 4,
  });

  const ctaHref = config.ctaTarget.startsWith('#')
    ? isHome
      ? config.ctaTarget
      : `/${config.ctaTarget}`
    : config.ctaTarget;

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 hidden transition-colors duration-200 md:block',
        scrolled || megaOpen
          ? 'border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl shadow-[var(--shadow-sm)]'
          : 'border-b border-transparent bg-[var(--bg-canvas)]/70 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex h-10 shrink-0 items-center gap-2 text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap transition-colors hover:text-[var(--accent-teal)]"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full accent-gradient-bg text-xs font-bold text-[var(--text-on-accent)]">
            {siteName.slice(0, 1).toUpperCase()}
          </span>
          <span>{siteName}</span>
        </Link>

        <nav
          aria-label="Primary"
          ref={containerRef}
          className="flex min-w-0 flex-1 items-center justify-center gap-1"
        >
          <PriorityLinks
            allItems={items}
            primaryItems={primaryItems}
            activeKey={activeKey}
            isHome={isHome}
            reducedMotion={reducedMotion}
            layoutId="classic-nav-active-pill"
            measureRef={measureRef}
            onNavigateItem={onNavigateItem}
          />
          <MoreMenu
            items={overflowItems}
            activeKey={activeKey}
            isHome={isHome}
            reducedMotion={reducedMotion}
            onNavigateItem={onNavigateItem}
          />
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={onToggleMega}
            aria-expanded={megaOpen}
            aria-controls="nav-mega-menu"
            aria-label="Toggle all sections menu"
            className={cn(
              'inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
              megaOpen
                ? 'border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-teal)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
            )}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          </button>

          {config.showCommandPalette ? (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette (Ctrl+K)"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <kbd className="hidden text-[10px] font-semibold text-[var(--text-muted)] lg:inline">
                ⌘K
              </kbd>
            </button>
          ) : null}

          <ThemeToggle />

          <a
            href={ctaHref}
            onClick={onCtaClick}
            className="inline-flex h-9 shrink-0 items-center rounded-full accent-gradient-bg px-4 text-xs font-semibold text-[var(--text-on-accent)] whitespace-nowrap transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
          >
            {config.ctaLabel}
          </a>
        </div>
      </div>
    </header>
  );
}
