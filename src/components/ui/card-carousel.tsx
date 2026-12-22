'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { getNextGalleryIndexFromSwipe, wrapGalleryIndex } from '@/lib/journey-beyond';
import { cn } from '@/lib/utils';

const DEFAULT_CARD_STEP_PX = 384; // 360px card width + 24px gap
const DEFAULT_AUTOPLAY_MS = 4500;

export interface UseCardCarouselOptions {
  itemCount: number;
  cardStepPx?: number;
  autoplayMs?: number;
  resetKey?: string;
}

export interface CardCarouselController {
  itemCount: number;
  safeIdx: number;
  reduced: boolean;
  userPaused: boolean;
  toggleUserPause: () => void;
  setDesktopPaused: (paused: boolean) => void;
  trackRef: RefObject<HTMLDivElement | null>;
  scrollToCard: (index: number) => void;
  handleDesktopStep: (delta: number) => void;
  handleTrackScroll: () => void;
  handleMobileDragEnd: (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => void;
  stepMobile: (delta: number) => void;
  setActiveIndex: (index: number) => void;
}

/**
 * Shared state & scroll/swipe controller for horizontal card carousels on desktop
 * and swipeable single-card carousels on mobile/tablet.
 */
export function useCardCarousel({
  itemCount,
  cardStepPx = DEFAULT_CARD_STEP_PX,
  autoplayMs = DEFAULT_AUTOPLAY_MS,
  resetKey,
}: UseCardCarouselOptions): CardCarouselController {
  const reduced = usePrefersReducedMotion();
  const [activeState, setActiveState] = useState<{ key: string | undefined; index: number }>({
    key: resetKey,
    index: 0,
  });
  const [desktopPaused, setDesktopPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const activeIndex = activeState.key === resetKey ? activeState.index : 0;
  const safeIdx = Math.min(activeIndex, Math.max(0, itemCount - 1));

  const setActiveIndex = useCallback(
    (updater: number | ((prev: number) => number)) => {
      setActiveState((prev) => {
        const base = prev.key === resetKey ? prev.index : 0;
        const nextIndex = typeof updater === 'function' ? updater(base) : updater;
        return { key: resetKey, index: nextIndex };
      });
    },
    [resetKey],
  );

  useEffect(() => {
    if (resetKey === undefined) return;
    trackRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [resetKey]);

  const scrollToCard = useCallback(
    (index: number) => {
      if (itemCount === 0) return;
      const clamped = Math.max(0, Math.min(index, itemCount - 1));
      setActiveIndex(clamped);
      const track = trackRef.current;
      if (!track) return;
      track.scrollTo({
        left: clamped * cardStepPx,
        behavior: reduced ? 'auto' : 'smooth',
      });
    },
    [cardStepPx, itemCount, reduced, setActiveIndex],
  );

  const handleDesktopStep = useCallback(
    (delta: number) => {
      if (itemCount === 0) return;
      const track = trackRef.current;
      if (!track) {
        setActiveIndex((prev) => wrapGalleryIndex(prev, delta, itemCount));
        return;
      }

      const maxScrollLeft = Math.max(0, track.scrollWidth - track.clientWidth);
      if (maxScrollLeft <= 4) {
        setActiveIndex((prev) => wrapGalleryIndex(prev, delta, itemCount));
        return;
      }

      if (delta > 0 && track.scrollLeft >= maxScrollLeft - 12) {
        scrollToCard(0);
        return;
      }
      if (delta < 0 && track.scrollLeft <= 12) {
        const lastStart = Math.max(0, Math.ceil(maxScrollLeft / cardStepPx));
        scrollToCard(Math.min(lastStart, itemCount - 1));
        return;
      }

      const nextIdx = wrapGalleryIndex(safeIdx, delta, itemCount);
      setActiveIndex(nextIdx);
      track.scrollBy({
        left: delta * cardStepPx,
        behavior: reduced ? 'auto' : 'smooth',
      });
    },
    [cardStepPx, itemCount, reduced, safeIdx, scrollToCard, setActiveIndex],
  );

  const handleTrackScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || itemCount <= 1) return;
    const maxScrollLeft = Math.max(1, track.scrollWidth - track.clientWidth);
    if (track.scrollLeft >= maxScrollLeft - 8) {
      setActiveIndex(itemCount - 1);
      return;
    }
    const approx = Math.round(track.scrollLeft / cardStepPx);
    const bounded = Math.max(0, Math.min(itemCount - 1, approx));
    if (bounded !== safeIdx) setActiveIndex(bounded);
  }, [cardStepPx, itemCount, safeIdx, setActiveIndex]);

  useEffect(() => {
    if (reduced || desktopPaused || userPaused || itemCount < 2) return;
    const timer = window.setInterval(() => {
      handleDesktopStep(1);
    }, autoplayMs);

    return () => window.clearInterval(timer);
  }, [autoplayMs, desktopPaused, handleDesktopStep, itemCount, reduced, userPaused]);

  const handleMobileDragEnd = useCallback(
    (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      const next = getNextGalleryIndexFromSwipe(safeIdx, itemCount, info.offset.x, info.velocity.x);
      if (next !== safeIdx) setActiveIndex(next);
    },
    [itemCount, safeIdx, setActiveIndex],
  );

  const stepMobile = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => wrapGalleryIndex(prev, delta, itemCount));
    },
    [itemCount, setActiveIndex],
  );

  const toggleUserPause = useCallback(() => {
    setUserPaused((prev) => !prev);
  }, []);

  return {
    itemCount,
    safeIdx,
    reduced,
    userPaused,
    toggleUserPause,
    setDesktopPaused,
    trackRef,
    scrollToCard,
    handleDesktopStep,
    handleTrackScroll,
    handleMobileDragEnd,
    stepMobile,
    setActiveIndex,
  };
}

interface CardCarouselControlsProps {
  carousel: CardCarouselController;
  itemLabel: string;
}

/**
 * Desktop header toolbar showing current slide counter (`01 / 07`), Play/Pause, and Prev/Next buttons.
 */
export function CardCarouselControls({ carousel, itemLabel }: CardCarouselControlsProps) {
  if (carousel.itemCount < 2) return null;

  return (
    <div className="hidden shrink-0 items-center gap-2 lg:flex">
      <span className="mr-1 text-xs font-medium text-[var(--text-muted)] tabular-nums">
        {String(carousel.safeIdx + 1).padStart(2, '0')} /{' '}
        {String(carousel.itemCount).padStart(2, '0')}
      </span>

      {!carousel.reduced && (
        <button
          type="button"
          onClick={carousel.toggleUserPause}
          aria-label={
            carousel.userPaused
              ? `Resume ${itemLabel} auto-scroll`
              : `Pause ${itemLabel} auto-scroll`
          }
          aria-pressed={carousel.userPaused}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
        >
          {carousel.userPaused ? (
            <Play className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={() => carousel.handleDesktopStep(-1)}
        aria-label={`Scroll ${itemLabel} left`}
        className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => carousel.handleDesktopStep(1)}
        aria-label={`Scroll ${itemLabel} right`}
        className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

interface CardCarouselViewportProps<T> {
  items: T[];
  carousel: CardCarouselController;
  getKey: (item: T) => string;
  getTitle: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  singularLabel: string;
  pluralLabel: string;
}

/**
 * Responsive carousel viewport:
 * - `lg+`: smooth snap horizontal scroller with hidden scrollbar and dot pagination.
 * - `< lg`: swipeable single-card carousel with dot pagination and prev/next controls.
 */
export function CardCarouselViewport<T>({
  items,
  carousel,
  getKey,
  getTitle,
  renderCard,
  singularLabel,
  pluralLabel,
}: CardCarouselViewportProps<T>) {
  const activeMobileItem = items[carousel.safeIdx];

  return (
    <>
      {/* Desktop: Interactive Horizontal Scroller (scrollbar hidden, navigated via dots, arrows & trackpad) */}
      <div
        className="hidden lg:block"
        onMouseEnter={() => carousel.setDesktopPaused(true)}
        onMouseLeave={() => carousel.setDesktopPaused(false)}
        onFocusCapture={() => carousel.setDesktopPaused(true)}
        onBlurCapture={() => carousel.setDesktopPaused(false)}
      >
        {items.length < 2 ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <div key={getKey(item)}>{renderCard(item)}</div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative">
              <div
                ref={carousel.trackRef}
                onScroll={carousel.handleTrackScroll}
                role="region"
                aria-label={`${pluralLabel} horizontal scroller`}
                tabIndex={0}
                className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] rounded-[var(--radius-lg)]"
              >
                {items.map((item) => (
                  <div key={getKey(item)} className="w-[360px] shrink-0 snap-start">
                    {renderCard(item)}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {items.map((item, idx) => (
                <button
                  key={getKey(item)}
                  type="button"
                  aria-label={`Jump to ${singularLabel} ${idx + 1} of ${items.length}: ${getTitle(item)}`}
                  aria-current={idx === carousel.safeIdx ? 'true' : undefined}
                  onClick={() => carousel.scrollToCard(idx)}
                  className={cn(
                    'h-2 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                    idx === carousel.safeIdx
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
                key={getKey(activeMobileItem)}
                drag={items.length > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                onDragEnd={carousel.handleMobileDragEnd}
                initial={carousel.reduced ? { opacity: 1 } : { opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={carousel.reduced ? { opacity: 0 } : { opacity: 0, x: -20 }}
                transition={{
                  duration: carousel.reduced ? 0 : 0.24,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={cn(items.length > 1 && 'cursor-grab active:cursor-grabbing')}
              >
                {renderCard(activeMobileItem)}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {items.length > 1 && (
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {items.map((item, idx) => (
                <button
                  key={getKey(item)}
                  type="button"
                  aria-label={`Show ${singularLabel} ${idx + 1} of ${items.length}`}
                  aria-current={idx === carousel.safeIdx ? 'true' : undefined}
                  onClick={() => carousel.setActiveIndex(idx)}
                  className={cn(
                    'h-2.5 rounded-full transition-all cursor-pointer',
                    idx === carousel.safeIdx
                      ? 'w-7 bg-accent-gradient'
                      : 'w-2.5 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]',
                  )}
                />
              ))}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => carousel.stepMobile(-1)}
                aria-label={`Previous ${singularLabel}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => carousel.stepMobile(1)}
                aria-label={`Next ${singularLabel}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
