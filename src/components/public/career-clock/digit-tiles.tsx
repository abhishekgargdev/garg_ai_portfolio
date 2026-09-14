'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

interface DigitTilesProps {
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  variant: 'total' | 'relevant';
}

function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

/**
 * Five tabular-numeral Rubik digit tiles (MO, DAYS, HRS, MIN, SEC).
 * The SEC tile is highlighted and animates every second with a crisp vertical slide.
 */
export function DigitTiles({
  months,
  days,
  hours,
  minutes,
  seconds,
  variant,
}: DigitTilesProps) {
  const reducedMotion = useReducedMotion();

  const tiles = [
    { key: 'mo', label: 'MO', value: padTwo(months), live: false },
    { key: 'days', label: 'DAYS', value: padTwo(days), live: false },
    { key: 'hrs', label: 'HRS', value: padTwo(hours), live: false },
    { key: 'min', label: 'MIN', value: padTwo(minutes), live: false },
    { key: 'sec', label: 'SEC', value: padTwo(seconds), live: true },
  ];

  const highlightBorder =
    variant === 'total'
      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-glow)]'
      : 'border-[var(--clock-relevant-from)]/50 bg-[var(--clock-relevant-from)]/10 shadow-[var(--shadow-glow)]';

  const highlightText =
    variant === 'total'
      ? 'text-[var(--accent-solid)]'
      : 'text-[var(--clock-relevant-from)]';

  return (
    <div className="grid w-full grid-cols-5 gap-2 sm:gap-2.5" aria-live="off">
      {tiles.map((tile) => (
        <div
          key={tile.key}
          className={cn(
            'flex flex-col items-center justify-center rounded-[var(--radius-md)] border px-1.5 py-2.5 sm:px-2 sm:py-3 transition-colors',
            tile.live
              ? highlightBorder
              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70',
          )}
        >
          <div className="relative h-7 sm:h-8 w-full overflow-hidden flex items-center justify-center">
            {tile.live ? (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={tile.value}
                  initial={reducedMotion ? { opacity: 0.7 } : { y: 12, opacity: 0 }}
                  animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { y: -12, opacity: 0 }}
                  transition={{ duration: reducedMotion ? 0.05 : 0.22, ease: 'easeOut' }}
                  className={cn(
                    'tabular-numerals text-lg sm:text-2xl font-bold tracking-wider leading-none',
                    highlightText,
                  )}
                >
                  {tile.value}
                </motion.span>
              </AnimatePresence>
            ) : (
              <span className="tabular-numerals text-lg sm:text-2xl font-bold tracking-wider leading-none text-[var(--text-primary)]">
                {tile.value}
              </span>
            )}
          </div>
          <span className="mt-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {tile.label}
          </span>
        </div>
      ))}
    </div>
  );
}
