'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Download, MessageCircle, Search, Smartphone, X } from 'lucide-react';
import { usePwa } from '@/components/pwa';
import { useToast } from '@/components/ui';
import { computeRovingIndex, groupNavItems } from '@/lib/navigation/filter';
import { downloadResumePdfClient } from '@/lib/resume/client-pdf-download';
import { cn } from '@/lib/utils';
import type { ResolvedNavItem } from '@/types/navigation';
import { resolveNavIcon } from './nav-icons';

interface MegaMenuProps {
  open: boolean;
  items: readonly ResolvedNavItem[];
  activeKey: string | null;
  isHome: boolean;
  showCommandPalette: boolean;
  reducedMotion: boolean;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onNavigateItem: (item: ResolvedNavItem) => void;
  onOpenChatbot: () => void;
  onOpenCommandPalette: () => void;
}

/**
 * Grouped Mega Menu rendered below the floating island (or classic bar).
 * Implements roving keyboard focus (arrows, Home, End, Escape returning focus to Menu trigger)
 * and a quick actions row (Download resume, Ask the assistant, Command palette).
 */
export function MegaMenu({
  open,
  items,
  activeKey,
  isHome,
  showCommandPalette,
  reducedMotion,
  triggerRef,
  onClose,
  onNavigateItem,
  onOpenChatbot,
  onOpenCommandPalette,
}: MegaMenuProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const pwa = usePwa();
  const { toast } = useToast();

  const grouped = useMemo(() => groupNavItems([...items]), [items]);
  const flatItems = useMemo(() => grouped.flatMap((group) => group.items), [grouped]);

  const indexByKey = useMemo(() => {
    const map = new Map<string, number>();
    flatItems.forEach((item, idx) => map.set(item.key, idx));
    return map;
  }, [flatItems]);

  useEffect(() => {
    if (!open) return;

    const activeIdx = activeKey ? (indexByKey.get(activeKey) ?? 0) : 0;
    const rafId = window.requestAnimationFrame(() => {
      setFocusedIndex(activeIdx);
      itemRefs.current[activeIdx]?.focus();
    });

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        (!triggerRef.current || !triggerRef.current.contains(target))
      ) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, activeKey, indexByKey, onClose, triggerRef]);

  const handleGridKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'ArrowRight' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      event.preventDefault();
      const next = computeRovingIndex(focusedIndex, flatItems.length, event.key, 2);
      if (next >= 0) {
        setFocusedIndex(next);
        itemRefs.current[next]?.focus();
      }
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          ref={panelRef}
          id="nav-mega-menu"
          role="dialog"
          aria-label="All portfolio sections"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.985 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
          transition={
            reducedMotion
              ? { duration: 0.12 }
              : { type: 'spring', stiffness: 420, damping: 34 }
          }
          className="mx-auto mt-2.5 w-full max-w-[min(860px,calc(100vw-32px))] overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 shadow-[var(--shadow-elevated)] backdrop-blur-2xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Explore Portfolio
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Use arrow keys to navigate groups or press Esc to close
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                triggerRef.current?.focus();
              }}
              aria-label="Close section menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            onKeyDown={handleGridKeyDown}
            className="grid max-h-[60vh] gap-5 overflow-y-auto p-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {grouped.map((section) => (
              <div key={section.group} className="space-y-2">
                <div className="px-1">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-teal)]">
                    {section.label}
                  </h3>
                </div>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = resolveNavIcon(item.icon);
                    const flatIdx = indexByKey.get(item.key) ?? 0;
                    const isActive = item.key === activeKey;
                    const cardClasses = cn(
                      'group flex items-start gap-3 rounded-[var(--radius-md)] border p-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]',
                      isActive
                        ? 'border-[var(--border-accent)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]/80 text-[var(--text-secondary)]',
                    );

                    const body = (
                      <>
                        <span
                          className={cn(
                            'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border transition-colors',
                            isActive
                              ? 'border-[var(--border-accent)] bg-[var(--bg-elevated)] text-[var(--accent-teal)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] group-hover:text-[var(--accent-teal)]',
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                            <span className="truncate">{item.label}</span>
                            {isActive ? (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-teal)]"
                                aria-hidden="true"
                              />
                            ) : null}
                          </span>
                          {item.description ? (
                            <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-[var(--text-muted)]">
                              {item.description}
                            </span>
                          ) : null}
                        </span>
                      </>
                    );

                    if (isHome && item.sectionId) {
                      return (
                        <a
                          key={item.key}
                          ref={(el) => {
                            itemRefs.current[flatIdx] = el;
                          }}
                          href={`#${item.sectionId}`}
                          tabIndex={focusedIndex === flatIdx ? 0 : -1}
                          aria-current={isActive ? 'location' : undefined}
                          onFocus={() => setFocusedIndex(flatIdx)}
                          onClick={(event) => {
                            event.preventDefault();
                            onClose();
                            onNavigateItem(item);
                          }}
                          className={cardClasses}
                        >
                          {body}
                        </a>
                      );
                    }

                    return (
                      <Link
                        key={item.key}
                        ref={(el) => {
                          itemRefs.current[flatIdx] = el;
                        }}
                        href={item.href}
                        tabIndex={focusedIndex === flatIdx ? 0 : -1}
                        aria-current={isActive ? 'location' : undefined}
                        onFocus={() => setFocusedIndex(flatIdx)}
                        onClick={() => {
                          onClose();
                          onNavigateItem(item);
                        }}
                        className={cardClasses}
                      >
                        {body}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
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
                className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-teal)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Resume</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChatbot();
                }}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-teal)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ask the Assistant</span>
              </button>

              {pwa && !pwa.isStandalone && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void pwa.triggerInstall();
                  }}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-teal)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Install App</span>
                </button>
              )}
            </div>

            {showCommandPalette ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCommandPalette();
                }}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sky)]"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Command Palette</span>
                <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                  Ctrl K
                </kbd>
              </button>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
