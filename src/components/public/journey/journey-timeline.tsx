'use client';

import { useRef } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import { JOURNEY_MILESTONE_META } from '@/constants/journey';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';
import { JourneyCard } from '@/components/public/journey/journey-card';
import type { JourneyItemData } from '@/types/journey';

interface JourneyTimelineProps {
  items: JourneyItemData[];
  onOpenLightbox: (item: JourneyItemData) => void;
}

/**
 * Vertical timeline with a scroll-drawn gradient center line, alternating left/right
 * desktop cards, single left-aligned mobile column, and viewport-activated glowing nodes.
 */
export function JourneyTimeline({ items, onOpenLightbox }: JourneyTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 78%', 'end 70%'],
  });

  const smoothScaleY = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <div ref={containerRef} className="relative">
      {/* Static muted rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-2 bottom-2 left-4 w-[2px] -translate-x-1/2 rounded-full bg-[var(--border-subtle)] md:left-1/2"
      />

      {/* Scroll-drawn gradient rail (scaleY tied to container scroll progress) */}
      <motion.div
        aria-hidden="true"
        style={{
          scaleY: reduced ? 1 : smoothScaleY,
          transformOrigin: 'top',
        }}
        className="pointer-events-none absolute top-2 bottom-2 left-4 w-[2px] -translate-x-1/2 rounded-full bg-gradient-to-b from-teal-400 via-cyan-400 to-sky-500 shadow-[0_0_14px_rgba(20,184,166,0.45)] md:left-1/2"
      />

      <ol className="relative space-y-10 md:space-y-12">
        {items.map((item, idx) => {
          const isLeft = idx % 2 === 0;
          const meta = JOURNEY_MILESTONE_META[item.milestoneType];

          return (
            <li
              key={item.id}
              className="relative grid grid-cols-1 md:grid-cols-2 md:items-start"
            >
              {/* Glowing milestone node centered on the rail */}
              <motion.span
                aria-hidden="true"
                initial={reduced ? { scale: 1, opacity: 1 } : { scale: 0.6, opacity: 0.4 }}
                whileInView={{ scale: 1, opacity: 1 }}
                viewport={{ once: true, amount: 0.45 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="absolute top-6 left-4 z-10 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border border-[var(--bg-canvas)] bg-[var(--bg-canvas)] md:left-1/2"
              >
                {!reduced && (
                  <motion.span
                    initial={{ scale: 0.8, opacity: 0 }}
                    whileInView={{ scale: [1, 1.9, 1], opacity: [0.55, 0, 0.25] }}
                    viewport={{ once: true, amount: 0.45 }}
                    transition={{ duration: 1.4, ease: 'easeOut' }}
                    className={cn(
                      'absolute inset-0 rounded-full ring-4',
                      meta.ringClass,
                    )}
                  />
                )}
                <span
                  className={cn(
                    'h-2.5 w-2.5 rounded-full shadow-[0_0_12px_rgba(20,184,166,0.65)]',
                    meta.dotClass,
                  )}
                />
              </motion.span>

              <div
                className={cn(
                  'pl-11 md:pl-0',
                  isLeft ? 'md:col-start-1 md:pr-10' : 'md:col-start-2 md:pl-10',
                )}
              >
                <JourneyCard
                  item={item}
                  side={isLeft ? 'left' : 'right'}
                  onOpenLightbox={onOpenLightbox}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
