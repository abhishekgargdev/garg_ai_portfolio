'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { PortfolioSectionKey } from '@/constants/sections';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

export interface NavItem {
  key: PortfolioSectionKey;
  label: string;
  href: string;
}

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  activeSection: PortfolioSectionKey | null;
  isHome: boolean;
  onSelectHomeSection: (key: PortfolioSectionKey) => void;
}

/**
 * Full-screen mobile navigation overlay with staggered link animation,
 * body scroll lock, and Escape-key dismissal.
 */
export function MobileMenu({
  open,
  onClose,
  items,
  activeSection,
  isHome,
  onSelectHomeSection,
}: MobileMenuProps) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="public-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.08 : 0.22 }}
          className="fixed inset-0 z-40 flex flex-col justify-center bg-[var(--bg-canvas)]/95 px-6 pt-20 pb-10 backdrop-blur-xl lg:hidden"
        >
          <nav aria-label="Primary mobile navigation" className="mx-auto w-full max-w-sm">
            {items.length === 0 ? (
              <p className="text-center text-sm text-[var(--text-muted)]">
                Portfolio sections will appear here once published.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {items.map((item, idx) => {
                  const isActive = isHome && activeSection === item.key;
                  return (
                    <motion.li
                      key={item.key}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
                      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      transition={{
                        duration: reducedMotion ? 0.06 : 0.24,
                        delay: reducedMotion ? 0 : idx * 0.04,
                        ease: 'easeOut',
                      }}
                    >
                      {isHome ? (
                        <a
                          href={`#${item.key}`}
                          onClick={(event) => {
                            event.preventDefault();
                            onSelectHomeSection(item.key);
                            onClose();
                          }}
                          className={cn(
                            'flex min-h-[44px] items-center justify-between rounded-[var(--radius-md)] px-4 py-2.5 text-lg font-medium transition-colors',
                            isActive
                              ? 'bg-[var(--bg-elevated)] text-[var(--accent-solid)] border border-[var(--border-accent)]'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]',
                          )}
                        >
                          <span>{item.label}</span>
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full bg-accent-gradient"
                            />
                          )}
                        </a>
                      ) : (
                        <Link
                          href={item.href}
                          onClick={onClose}
                          className="flex min-h-[44px] items-center justify-between rounded-[var(--radius-md)] px-4 py-2.5 text-lg font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors"
                        >
                          <span>{item.label}</span>
                        </Link>
                      )}
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </nav>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
