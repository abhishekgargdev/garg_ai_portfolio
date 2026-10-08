'use client';

import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

export interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  className?: string;
}

/**
 * Smoothly interpolates numeric KPI values using requestAnimationFrame
 * while respecting prefers-reduced-motion and enforcing tabular-nums.
 */
export function AnimatedCounter({
  value,
  durationMs = 650,
  className = '',
}: AnimatedCounterProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [displayValue, setDisplayValue] = useState(value);
  const previousRef = useRef(value);

  useEffect(() => {
    if (reducedMotion) {
      previousRef.current = value;
      return;
    }

    const startValue = previousRef.current;
    const delta = value - startValue;
    if (delta === 0) return;

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startValue + delta * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        previousRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      previousRef.current = value;
    };
  }, [value, durationMs, reducedMotion]);

  const rendered = reducedMotion ? value : displayValue;
  return <span className={`tabular-nums ${className}`}>{rendered.toLocaleString()}</span>;
}
