'use client';

import { useEffect, useRef, useState } from 'react';
import { NAV_SCROLL } from '@/constants/navigation';

export type ScrollDirection = 'up' | 'down' | 'idle';

export interface ScrollMetrics {
  scrollY: number;
  direction: ScrollDirection;
  /** Document scroll progress clamped to [0, 1] */
  progress: number;
  isAtTop: boolean;
  isPastMorph: boolean;
}

const INITIAL_METRICS: ScrollMetrics = {
  scrollY: 0,
  direction: 'idle',
  progress: 0,
  isAtTop: true,
  isPastMorph: false,
};

/**
 * Tracks scroll position, direction, and reading progress using a passive scroll listener
 * throttled to animation frames (`requestAnimationFrame`).
 */
export function useScrollDirection(
  morphThresholdPx: number = NAV_SCROLL.MORPH_THRESHOLD_PX,
): ScrollMetrics {
  const [metrics, setMetrics] = useState<ScrollMetrics>(INITIAL_METRICS);
  const lastYRef = useRef(0);
  const directionRef = useRef<ScrollDirection>('idle');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const currentY = Math.max(0, window.scrollY);
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.min(1, Math.max(0, currentY / docHeight));
      const delta = currentY - lastYRef.current;

      let nextDirection = directionRef.current;
      if (currentY <= 12) {
        nextDirection = 'idle';
      } else if (delta > NAV_SCROLL.DIRECTION_DELTA_PX) {
        nextDirection = 'down';
      } else if (delta < -NAV_SCROLL.DIRECTION_DELTA_PX) {
        nextDirection = 'up';
      }

      directionRef.current = nextDirection;
      lastYRef.current = currentY;

      const isAtTop = currentY <= 16;
      const isPastMorph = currentY > morphThresholdPx;

      setMetrics((prev) => {
        if (
          Math.abs(prev.scrollY - currentY) < 1 &&
          prev.direction === nextDirection &&
          Math.abs(prev.progress - progress) < 0.005 &&
          prev.isAtTop === isAtTop &&
          prev.isPastMorph === isPastMorph
        ) {
          return prev;
        }
        return {
          scrollY: currentY,
          direction: nextDirection,
          progress,
          isAtTop,
          isPastMorph,
        };
      });
    };

    const onScroll = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(measure);
    };

    rafId = window.requestAnimationFrame(measure);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [morphThresholdPx]);

  return metrics;
}
