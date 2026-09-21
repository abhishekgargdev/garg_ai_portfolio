'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { EXPERIENCE_SECTION_COPY } from '@/constants/credentials';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { formatDateRange } from '@/lib/credentials';
import { cn } from '@/lib/utils';
import { ScrollReveal } from '@/components/motion';
import { SectionHeader } from '@/components/ui';
import { ExperienceDetail } from '@/components/public/experience/experience-detail';
import type { ExperienceItemData } from '@/types/credentials';

interface ExperienceSectionProps {
  items: ExperienceItemData[];
  referenceDateIso: string;
}

/**
 * Master-detail Experience showcase:
 * - Desktop (lg+): vertical keyboard-navigable tab list on the left with teal active bar
 *   and cross-fading detail panel on the right.
 * - Mobile (< lg): single-open animated accordion list.
 */
export function ExperienceSection({ items, referenceDateIso }: ExperienceSectionProps) {
  const reduced = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [mobileOpenIndex, setMobileOpenIndex] = useState<number | null>(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const safeIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const activeItem = items[safeIndex];

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % items.length;
    } else if (e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + items.length) % items.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = items.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      setActiveIndex(nextIdx);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <section
      id="experience"
      aria-label="Professional Experience"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <SectionHeader
            eyebrow={EXPERIENCE_SECTION_COPY.eyebrow}
            title={EXPERIENCE_SECTION_COPY.title}
            subtitle={EXPERIENCE_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        {/* Desktop Master-Detail */}
        <div className="hidden gap-8 lg:grid lg:grid-cols-12 lg:items-start">
          <div
            role="tablist"
            aria-label="Work experience roles"
            aria-orientation="vertical"
            className="space-y-2.5 lg:col-span-4"
          >
            {items.map((item, idx) => {
              const selected = idx === safeIndex;
              const isCurrent = item.end === null;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`exp-tab-${item.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`exp-panel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={cn(
                    'relative w-full rounded-[var(--radius-lg)] border p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer',
                    selected
                      ? 'border-[var(--accent-solid)]/50 bg-[var(--bg-surface)] shadow-[var(--shadow-glow)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-glass)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)]/80',
                  )}
                >
                  {selected && (
                    <motion.span
                      layoutId="experience-active-bar"
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 360, damping: 32 }
                      }
                      aria-hidden="true"
                      className="absolute top-3 bottom-3 left-0 w-1 rounded-r-full bg-accent-gradient"
                    />
                  )}
                  <div className="pl-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {item.company}
                      </p>
                      {isCurrent && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                          <span>Now</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {item.role}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatDateRange(item.start, item.end)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            <AnimatePresence mode="wait">
              {activeItem && (
                <motion.div
                  key={activeItem.id}
                  id={`exp-panel-${activeItem.id}`}
                  role="tabpanel"
                  aria-labelledby={`exp-tab-${activeItem.id}`}
                  initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: reduced ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="surface-glass rounded-[var(--radius-xl)] p-7 sm:p-8"
                >
                  <ExperienceDetail
                    item={activeItem}
                    referenceDateIso={referenceDateIso}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Mobile Single-Open Accordion */}
        <div className="space-y-3 lg:hidden">
          {items.map((item, idx) => {
            const isOpen = mobileOpenIndex === idx;
            const isCurrent = item.end === null;
            return (
              <div
                key={item.id}
                className={cn(
                  'overflow-hidden rounded-[var(--radius-xl)] border transition-colors',
                  isOpen
                    ? 'border-[var(--accent-solid)]/50 bg-[var(--bg-surface)]'
                    : 'border-[var(--border-subtle)] surface-glass',
                )}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`exp-mobile-${item.id}`}
                  onClick={() => setMobileOpenIndex(isOpen ? null : idx)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {item.company}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-medium text-emerald-400">
                          Present
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {item.role} · {formatDateRange(item.start, item.end)}
                    </p>
                  </div>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200',
                      isOpen && 'rotate-180 text-[var(--accent-solid)]',
                    )}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={`exp-mobile-${item.id}`}
                      initial={reduced ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduced ? { height: 0, opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: reduced ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-[var(--border-subtle)] px-5 py-5">
                        <ExperienceDetail
                          item={item}
                          referenceDateIso={referenceDateIso}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
