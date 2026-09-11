'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ResolvedNavItem } from '@/types/navigation';
import { resolveNavIcon } from './nav-icons';

interface MobileDockProps {
  items: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  hidden: boolean;
  sheetOpen: boolean;
  reducedMotion: boolean;
  onNavigateItem: (item: ResolvedNavItem) => void;
  onOpenSheet: () => void;
}

/**
 * Fixed glass bottom dock rendered on mobile (< 768px) with safe-area padding,
 * up to 4 pinned items + More button, sliding active indicator, and 44px min tap targets.
 * Smoothly hides on scroll down and returns on scroll up.
 */
export function MobileDock({
  items,
  activeKey,
  isHome,
  hidden,
  sheetOpen,
  reducedMotion,
  onNavigateItem,
  onOpenSheet,
}: MobileDockProps) {
  const isOverflowActive = Boolean(activeKey) && !items.some((item) => item.key === activeKey);

  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        'fixed inset-x-0 bottom-0 z-50 px-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-1 transition-transform duration-200 md:hidden',
        hidden && !sheetOpen ? 'translate-y-[120%]' : 'translate-y-0',
      )}
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1 rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-glass)] p-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-2xl">
        {items.map((item) => {
          const Icon = resolveNavIcon(item.icon);
          const isActive = activeKey === item.key;
          const classes = cn(
            'relative flex min-h-[48px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-lg)] px-1 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
            isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
          );

          const indicator = isActive ? (
            <motion.span
              layoutId="dock-active-pill"
              transition={
                reducedMotion
                  ? { duration: 0.08 }
                  : { type: 'spring', stiffness: 420, damping: 32 }
              }
              className="absolute inset-0 -z-10 rounded-[var(--radius-lg)] border border-[var(--border-accent)] bg-[var(--bg-elevated)]"
            />
          ) : null;

          const inner = (
            <>
              {indicator}
              <Icon
                className={cn('h-4 w-4 shrink-0', isActive && 'text-[var(--accent-teal)]')}
                aria-hidden="true"
              />
              <span className="max-w-full truncate leading-none">{item.label}</span>
            </>
          );

          if (isHome && item.sectionId) {
            return (
              <a
                key={item.key}
                href={`#${item.sectionId}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onNavigateItem(item);
                }}
                className={classes}
              >
                {inner}
              </a>
            );
          }

          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => onNavigateItem(item)}
              className={classes}
            >
              {inner}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenSheet}
          aria-expanded={sheetOpen}
          aria-controls="mobile-nav-sheet"
          aria-label="Open all sections sheet"
          className={cn(
            'relative flex min-h-[48px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-lg)] px-1 text-[10px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
            sheetOpen || isOverflowActive
              ? 'text-[var(--accent-teal)]'
              : 'text-[var(--text-muted)]',
          )}
        >
          <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="leading-none">More</span>
        </button>
      </div>
    </nav>
  );
}
