'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import type { ResolvedNavItem } from '@/types/navigation';

interface DotRailProps {
  items: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  hidden: boolean;
  reducedMotion: boolean;
  onNavigateItem: (item: ResolvedNavItem) => void;
}

/**
 * Fixed right-edge section indicator rail shown on wide viewports (>= 1280px).
 * Automatically hides while the MegaMenu is open.
 */
export function DotRail({
  items,
  activeKey,
  isHome,
  hidden,
  reducedMotion,
  onNavigateItem,
}: DotRailProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  if (hidden || items.length === 0) return null;

  return (
    <aside
      aria-label="Page sections"
      className="fixed right-4 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-2.5 xl:flex"
    >
      {items.map((item) => {
        const isActive = activeKey === item.key;
        const showLabel = hoveredKey === item.key;
        const dotEl = (
          <span
            className={cn(
              'block rounded-full transition-all duration-200',
              isActive
                ? 'h-3 w-3 bg-[var(--accent-teal)] ring-4 ring-[var(--accent-teal)]/20 shadow-[0_0_12px_var(--accent-teal)]'
                : 'h-2 w-2 bg-[var(--border-strong)] group-hover:scale-125 group-hover:bg-[var(--text-secondary)]',
            )}
          />
        );

        const tooltip = (
          <AnimatePresence>
            {showLabel ? (
              <motion.span
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 6 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 6 }}
                transition={{ duration: 0.14 }}
                className="pointer-events-none mr-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/95 px-2 py-1 text-[11px] font-medium whitespace-nowrap text-[var(--text-primary)] shadow-[var(--shadow-sm)] backdrop-blur-md"
              >
                {item.label}
              </motion.span>
            ) : null}
          </AnimatePresence>
        );

        const sharedProps = {
          onMouseEnter: () => setHoveredKey(item.key),
          onMouseLeave: () => setHoveredKey(null),
          onFocus: () => setHoveredKey(item.key),
          onBlur: () => setHoveredKey(null),
          'aria-label': `Jump to ${item.label}`,
          'aria-current': isActive ? ('location' as const) : undefined,
          className:
            'group relative inline-flex h-6 items-center justify-end px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)] rounded-full',
        };

        if (isHome && item.sectionId) {
          return (
            <a
              key={item.key}
              href={`#${item.sectionId}`}
              onClick={(event) => {
                event.preventDefault();
                onNavigateItem(item);
              }}
              {...sharedProps}
            >
              {tooltip}
              {dotEl}
            </a>
          );
        }

        return (
          <Link
            key={item.key}
            href={item.href}
            onClick={() => onNavigateItem(item)}
            {...sharedProps}
          >
            {tooltip}
            {dotEl}
          </Link>
        );
      })}
    </aside>
  );
}
