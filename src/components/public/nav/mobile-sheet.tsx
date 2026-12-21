'use client';

import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Download, MessageCircle, Search, X } from 'lucide-react';
import { useToast } from '@/components/ui';
import { groupNavItems } from '@/lib/navigation/filter';
import { downloadResumePdfClient } from '@/lib/resume/client-pdf-download';
import { cn } from '@/lib/utils';
import type { ResolvedNavItem } from '@/types/navigation';
import { resolveNavIcon } from './nav-icons';

interface MobileSheetProps {
  open: boolean;
  items: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  showCommandPalette: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onNavigateItem: (item: ResolvedNavItem) => void;
  onOpenChatbot: () => void;
  onOpenCommandPalette: () => void;
}

/**
 * Mobile bottom sheet opened from the MobileDock "More" button.
 * Includes swipe-down-to-close drag handle, backdrop, focus trap, body scroll lock,
 * 3-column grouped icon grid, and quick actions.
 */
export function MobileSheet({
  open,
  items,
  activeKey,
  isHome,
  showCommandPalette,
  reducedMotion,
  onClose,
  onNavigateItem,
  onOpenChatbot,
  onOpenCommandPalette,
}: MobileSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const { toast } = useToast();
  const swipeStartYRef = useRef<number | null>(null);

  const grouped = useMemo(() => groupNavItems([...items]), [items]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      const firstFocusable = sheetRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), [href]',
      );
      firstFocusable?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const handleDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    swipeStartYRef.current = event.clientY;
  };

  const handleDragEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const delta = event.clientY - swipeStartYRef.current;
    swipeStartYRef.current = null;
    if (delta > 56) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[80] md:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            ref={sheetRef}
            id="mobile-nav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Portfolio sections sheet"
            initial={reducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={
              reducedMotion
                ? { duration: 0.14 }
                : { type: 'spring', stiffness: 380, damping: 36 }
            }
            className="fixed inset-x-0 bottom-0 z-10 flex max-h-[82vh] flex-col overflow-hidden rounded-t-[24px] border-t border-[var(--border-strong)] bg-[var(--bg-elevated)]/98 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-elevated)] backdrop-blur-2xl"
          >
            {/* Swipe Handle */}
            <div
              onPointerDown={handleDragStart}
              onPointerUp={handleDragEnd}
              className="flex flex-col items-center px-4 pb-2 pt-3 touch-none"
            >
              <span className="h-1.5 w-11 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
              <div className="mt-2.5 flex w-full items-center justify-between">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Navigate</p>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close navigation sheet"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Grouped 3-column icon grid */}
            <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
              {grouped.map((group) => (
                <div key={group.group} className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-teal)]">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {group.items.map((item) => {
                      const Icon = resolveNavIcon(item.icon);
                      const isActive = item.key === activeKey;
                      const tileClasses = cn(
                        'flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] border px-2 py-2.5 text-center text-xs font-medium transition-colors',
                        isActive
                          ? 'border-[var(--border-accent)] bg-[var(--bg-surface)] text-[var(--accent-teal)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]',
                      );

                      const content = (
                        <>
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="line-clamp-1 w-full text-[11px] leading-tight">
                            {item.label}
                          </span>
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
                              onClose();
                              onNavigateItem(item);
                            }}
                            className={tileClasses}
                          >
                            {content}
                          </a>
                        );
                      }

                      return (
                        <Link
                          key={item.key}
                          href={item.href}
                          aria-current={isActive ? 'location' : undefined}
                          onClick={() => {
                            onClose();
                            onNavigateItem(item);
                          }}
                          className={tileClasses}
                        >
                          {content}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Actions Row */}
            <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 pt-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void downloadResumePdfClient().catch((err) => {
                    toast({
                      variant: 'error',
                      title: 'Resume unavailable',
                      description: err instanceof Error ? err.message : 'Unable to generate PDF.',
                    });
                  });
                }}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                <span>Resume</span>
              </button>

              {showCommandPalette ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCommandPalette();
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                  <span>Search</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChatbot();
                }}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                <span>Assistant</span>
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
