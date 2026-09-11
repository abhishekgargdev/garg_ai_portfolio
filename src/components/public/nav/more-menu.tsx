'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { computeRovingIndex } from '@/lib/navigation/filter';
import { cn } from '@/lib/utils';
import type { ResolvedNavItem } from '@/types/navigation';
import { resolveNavIcon } from './nav-icons';

interface MoreMenuProps {
  items: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  reducedMotion: boolean;
  onNavigateItem: (item: ResolvedNavItem) => void;
}

/**
 * Overflow dropdown rendered when Priority+ links exceed available inline width.
 */
export function MoreMenu({
  items,
  activeKey,
  isHome,
  reducedMotion,
  onNavigateItem,
}: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const hasActiveOverflow = items.some((item) => item.key === activeKey);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[focusedIndex]?.focus();
  }, [open, focusedIndex]);

  if (items.length === 0) return null;

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      event.preventDefault();
      const next = computeRovingIndex(focusedIndex, items.length, event.key, 1);
      if (next >= 0) setFocusedIndex(next);
    }
  };

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setFocusedIndex(0);
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="nav-more-dropdown"
        className={cn(
          'inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
          hasActiveOverflow || open
            ? 'border border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
        )}
      >
        <span>More</span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 transition-transform duration-150', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id="nav-more-dropdown"
            role="menu"
            aria-label="More navigation links"
            onKeyDown={handleMenuKeyDown}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2.5 w-60 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 p-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-xl z-50"
          >
            {items.map((item, idx) => {
              const Icon = resolveNavIcon(item.icon);
              const isActive = item.key === activeKey;
              const sharedClasses = cn(
                'flex items-center gap-2.5 rounded-[var(--radius-md)] px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
                isActive
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-teal)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]',
              );

              if (isHome && item.sectionId) {
                return (
                  <a
                    key={item.key}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    role="menuitem"
                    tabIndex={focusedIndex === idx ? 0 : -1}
                    href={`#${item.sectionId}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      setOpen(false);
                      onNavigateItem(item);
                    }}
                    className={sharedClasses}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </a>
                );
              }

              return (
                <Link
                  key={item.key}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  role="menuitem"
                  tabIndex={focusedIndex === idx ? 0 : -1}
                  href={item.href}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => {
                    setOpen(false);
                    onNavigateItem(item);
                  }}
                  className={sharedClasses}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
