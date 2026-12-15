'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import type { ResolvedNavItem } from '@/types/navigation';

interface PriorityLinksProps {
  allItems: readonly ResolvedNavItem[];
  primaryItems: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  reducedMotion: boolean;
  layoutId: string;
  measureRef: React.RefObject<HTMLDivElement | null>;
  onNavigateItem: (item: ResolvedNavItem) => void;
}

/**
 * Renders priority-ordered inline navigation links with a shared Framer Motion sliding pill
 * and an off-screen measurement strip so `usePriorityNav` knows exact link widths.
 */
export function PriorityLinks({
  allItems,
  primaryItems,
  activeKey,
  isHome,
  reducedMotion,
  layoutId,
  measureRef,
  onNavigateItem,
}: PriorityLinksProps) {
  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>, item: ResolvedNavItem) => {
    if (isHome && item.sectionId) {
      event.preventDefault();
      onNavigateItem(item);
    } else {
      onNavigateItem(item);
    }
  };

  return (
    <>
      {/* Hidden intrinsic-width measurement strip (zero impact on document width or flow) */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none fixed -top-[9999px] left-0 flex items-center gap-1 whitespace-nowrap opacity-0"
      >
        {allItems.map((item) => (
          <span
            key={item.key}
            data-nav-measure-key={item.key}
            className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium whitespace-nowrap"
          >
            {item.label}
          </span>
        ))}
      </div>

      <div className="flex min-w-0 items-center gap-1">
        {primaryItems.map((item) => {
          const isActive = activeKey === item.key;
          const classes = cn(
            'relative isolate inline-flex h-9 shrink-0 items-center rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
            isActive
              ? 'text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          );

          const pill = isActive ? (
            <motion.span
              layoutId={layoutId}
              transition={
                reducedMotion
                  ? { duration: 0.08 }
                  : { type: 'spring', stiffness: 420, damping: 34 }
              }
              className="absolute inset-0 z-0 rounded-full border border-[var(--border-accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-sm)]"
            />
          ) : null;

          if (isHome && item.sectionId) {
            return (
              <a
                key={item.key}
                href={`#${item.sectionId}`}
                onClick={(event) => handleLinkClick(event, item)}
                aria-current={isActive ? 'location' : undefined}
                className={classes}
              >
                {pill}
                <span className="relative z-10">{item.label}</span>
              </a>
            );
          }

          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => onNavigateItem(item)}
              aria-current={isActive ? 'location' : undefined}
              className={classes}
            >
              {pill}
              <span className="relative z-10">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}
