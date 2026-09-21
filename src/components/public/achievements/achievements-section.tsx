'use client';

import { useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ACHIEVEMENTS_SECTION_COPY } from '@/constants/credentials';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { getNextGalleryIndexFromSwipe, wrapGalleryIndex } from '@/lib/journey-beyond';
import { cn } from '@/lib/utils';
import { ScrollReveal } from '@/components/motion';
import { SectionHeader } from '@/components/ui';
import { AchievementCard } from '@/components/public/achievements/achievement-card';
import type { AchievementItemData } from '@/types/credentials';

interface AchievementsSectionProps {
  items: AchievementItemData[];
}

/**
 * Achievements section:
 * - Large screens (lg+): smooth infinite horizontal marquee that pauses on hover/focus
 *   (falls back to a static grid under `prefers-reduced-motion`).
 * - Mobile & tablet (< lg): swipeable carousel with prev/next buttons and dot indicators.
 */
export function AchievementsSection({ items }: AchievementsSectionProps) {
  const reduced = usePrefersReducedMotion();
  const [mobileIndex, setMobileIndex] = useState(0);

  const safeIdx = Math.min(mobileIndex, Math.max(0, items.length - 1));
  const activeMobileItem = items[safeIdx];
  const marqueeLoop = items.length >= 2 ? [...items, ...items] : items;

  const handleMobileDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const next = getNextGalleryIndexFromSwipe(safeIdx, items.length, info.offset.x, info.velocity.x);
    if (next !== safeIdx) setMobileIndex(next);
  };

  return (
    <section
      id="achievements"
      aria-label="Key Achievements"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)] overflow-hidden"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <SectionHeader
            eyebrow={ACHIEVEMENTS_SECTION_COPY.eyebrow}
            title={ACHIEVEMENTS_SECTION_COPY.title}
            subtitle={ACHIEVEMENTS_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        {/* Desktop: Auto-scrolling marquee with pause-on-hover (or static grid when reduced motion) */}
        <div className="hidden lg:block">
          {reduced || items.length < 2 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <AchievementCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <div className="ag-marquee-hover-pause relative -mx-4 overflow-hidden px-4 py-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[var(--bg-canvas)] to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
              />

              <div className="ag-marquee-track flex w-max gap-6">
                {marqueeLoop.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    aria-hidden={idx >= items.length ? true : undefined}
                    className="w-[360px] shrink-0"
                  >
                    <AchievementCard item={item} animateCount={idx < items.length} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Mobile & Tablet: Swipeable Carousel */}
        <div className="space-y-4 lg:hidden">
          <div className="overflow-hidden">
            <AnimatePresence mode="wait">
              {activeMobileItem && (
                <motion.div
                  key={activeMobileItem.id}
                  drag={items.length > 1 ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.2}
                  onDragEnd={handleMobileDragEnd}
                  initial={reduced ? { opacity: 1 } : { opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, x: -20 }}
                  transition={{ duration: reduced ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className={cn(items.length > 1 && 'cursor-grab active:cursor-grabbing')}
                >
                  <AchievementCard item={activeMobileItem} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {items.length > 1 && (
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Show achievement ${idx + 1} of ${items.length}`}
                    aria-current={idx === safeIdx ? 'true' : undefined}
                    onClick={() => setMobileIndex(idx)}
                    className={cn(
                      'h-2.5 rounded-full transition-all cursor-pointer',
                      idx === safeIdx
                        ? 'w-7 bg-accent-gradient'
                        : 'w-2.5 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]',
                    )}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileIndex((prev) => wrapGalleryIndex(prev, -1, items.length))}
                  aria-label="Previous achievement"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileIndex((prev) => wrapGalleryIndex(prev, 1, items.length))}
                  aria-label="Next achievement"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
