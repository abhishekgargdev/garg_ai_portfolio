'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Compass } from 'lucide-react';
import { ABOUT_UI_CONFIG } from '@/constants/about';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

interface FocusCarouselProps {
  items: string[];
}

/**
 * Rotating "Currently focused on" chip carousel.
 * Auto-advances smoothly, pauses on hover/focus, and honors prefers-reduced-motion.
 */
export function FocusCarousel({ items }: FocusCarouselProps) {
  const reducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = items.length > 0 ? activeIndex % items.length : 0;

  useEffect(() => {
    if (reducedMotion || paused || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, ABOUT_UI_CONFIG.FOCUS_ROTATE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [items.length, paused, reducedMotion]);

  if (items.length === 0) return null;

  const currentItem = items[safeIndex] ?? items[0];

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="surface-glass rounded-[var(--radius-lg)] p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-solid)]">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Currently focused on</span>
        </div>

        {items.length > 1 && (
          <div className="flex items-center gap-1.5">
            {items.map((item, idx) => (
              <button
                key={item}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Focus item ${idx + 1}: ${item}`}
                aria-current={idx === safeIndex ? 'true' : undefined}
                className={cn(
                  'h-1.5 rounded-full transition-all cursor-pointer',
                  idx === safeIndex
                    ? 'w-5 bg-accent-gradient'
                    : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]',
                )}
              />
            ))}
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next focus topic"
              className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="relative min-h-[2.75rem] flex items-center overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentItem}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={{ duration: reducedMotion ? 0.08 : 0.25, ease: 'easeOut' }}
            className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-sm font-medium text-[var(--text-primary)]"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-accent-gradient"
            />
            <span className="truncate sm:whitespace-normal">{currentItem}</span>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
