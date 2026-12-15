'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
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

const CARD_STEP_PX = 384; // 360px card + 24px gap
const DESKTOP_AUTOPLAY_MS = 4500;

/**
 * Achievements section:
 * - Large screens (lg+): interactive horizontal scroller with custom scrollbar,
 *   Prev/Next controls, dot indicators, hover/focus pause, and smooth auto-advance.
 * - Mobile & tablet (< lg): swipeable carousel with prev/next buttons and dot indicators.
 */
export function AchievementsSection({ items }: AchievementsSectionProps) {
  const reduced = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [desktopPaused, setDesktopPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const safeIdx = Math.min(activeIndex, Math.max(0, items.length - 1));
  const activeMobileItem = items[safeIdx];

  const scrollToCard = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, items.length - 1));
      setActiveIndex(clamped);
      const track = trackRef.current;
      if (!track) return;
      const targetLeft = clamped * CARD_STEP_PX;
      track.scrollTo({
        left: targetLeft,
        behavior: reduced ? 'auto' : 'smooth',
      });
    },
    [items.length, reduced],
  );

  const handleDesktopStep = useCallback(
    (delta: number) => {
      if (items.length === 0) return;
      const track = trackRef.current;
      if (!track) {
        setActiveIndex((prev) => wrapGalleryIndex(prev, delta, items.length));
        return;
      }

      const maxScrollLeft = Math.max(0, track.scrollWidth - track.clientWidth);
      if (maxScrollLeft <= 4) {
        setActiveIndex((prev) => wrapGalleryIndex(prev, delta, items.length));
        return;
      }

      if (delta > 0 && track.scrollLeft >= maxScrollLeft - 12) {
        scrollToCard(0);
        return;
      }
      if (delta < 0 && track.scrollLeft <= 12) {
        const lastStart = Math.max(0, Math.ceil(maxScrollLeft / CARD_STEP_PX));
        scrollToCard(Math.min(lastStart, items.length - 1));
        return;
      }

      const nextIdx = wrapGalleryIndex(safeIdx, delta, items.length);
      setActiveIndex(nextIdx);
      track.scrollBy({
        left: delta * CARD_STEP_PX,
        behavior: reduced ? 'auto' : 'smooth',
      });
    },
    [items.length, reduced, safeIdx, scrollToCard],
  );

  // Sync active dot index as user drags/scrolls the horizontal scrollbar manually
  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track || items.length <= 1) return;
    const maxScrollLeft = Math.max(1, track.scrollWidth - track.clientWidth);
    if (track.scrollLeft >= maxScrollLeft - 8) {
      setActiveIndex(items.length - 1);
      return;
    }
    const approx = Math.round(track.scrollLeft / CARD_STEP_PX);
    const bounded = Math.max(0, Math.min(items.length - 1, approx));
    if (bounded !== safeIdx) setActiveIndex(bounded);
  };

  // Gentle auto-scroll on desktop unless paused or reduced motion
  useEffect(() => {
    if (reduced || desktopPaused || userPaused || items.length < 2) return;
    const timer = window.setInterval(() => {
      handleDesktopStep(1);
    }, DESKTOP_AUTOPLAY_MS);

    return () => window.clearInterval(timer);
  }, [desktopPaused, handleDesktopStep, items.length, reduced, userPaused]);

  const handleMobileDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const next = getNextGalleryIndexFromSwipe(safeIdx, items.length, info.offset.x, info.velocity.x);
    if (next !== safeIdx) setActiveIndex(next);
  };

  return (
    <section
      id="achievements"
      aria-label="Key Achievements"
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <ScrollReveal>
            <SectionHeader
              eyebrow={ACHIEVEMENTS_SECTION_COPY.eyebrow}
              title={ACHIEVEMENTS_SECTION_COPY.title}
              subtitle={ACHIEVEMENTS_SECTION_COPY.subtitle}
            />
          </ScrollReveal>

          {/* Desktop Scroller Controls */}
          {items.length >= 2 && (
            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              <span className="mr-1 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                {String(safeIdx + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
              </span>

              {!reduced && (
                <button
                  type="button"
                  onClick={() => setUserPaused((p) => !p)}
                  aria-label={userPaused ? 'Resume achievements auto-scroll' : 'Pause achievements auto-scroll'}
                  aria-pressed={userPaused}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {userPaused ? (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleDesktopStep(-1)}
                aria-label="Scroll achievements left"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleDesktopStep(1)}
                aria-label="Scroll achievements right"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Desktop: Interactive Horizontal Scroller (scrollbar hidden, navigated via dots, arrows & trackpad) */}
        <div
          className="hidden lg:block"
          onMouseEnter={() => setDesktopPaused(true)}
          onMouseLeave={() => setDesktopPaused(false)}
          onFocusCapture={() => setDesktopPaused(true)}
          onBlurCapture={() => setDesktopPaused(false)}
        >
          {items.length < 2 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <AchievementCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <div
                  ref={trackRef}
                  onScroll={handleTrackScroll}
                  role="region"
                  aria-label="Achievements horizontal scroller"
                  tabIndex={0}
                  className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] rounded-[var(--radius-lg)]"
                >
                  {items.map((item) => (
                    <div key={item.id} className="w-[360px] shrink-0 snap-start">
                      <AchievementCard item={item} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                {items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Jump to achievement ${idx + 1} of ${items.length}: ${item.title}`}
                    aria-current={idx === safeIdx ? 'true' : undefined}
                    onClick={() => scrollToCard(idx)}
                    className={cn(
                      'h-2 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                      idx === safeIdx
                        ? 'w-7 bg-accent-gradient'
                        : 'w-2 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]',
                    )}
                  />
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
                    onClick={() => setActiveIndex(idx)}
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
                  onClick={() => setActiveIndex((prev) => wrapGalleryIndex(prev, -1, items.length))}
                  aria-label="Previous achievement"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => wrapGalleryIndex(prev, 1, items.length))}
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
