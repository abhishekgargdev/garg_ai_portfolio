'use client';

import { useId } from 'react';
import { motion } from 'motion/react';
import { CAREER_CLOCK_RING_CONFIG } from '@/constants/about';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

interface TenureRingProps {
  years: number;
  yearProgress: number;
  variant: 'total' | 'relevant';
  ariaLabel: string;
}

/**
 * SVG circular progress ring showing progress toward the next full year of tenure.
 * Uses teal gradient for Total Experience and blue gradient for Relevant Experience.
 */
export function TenureRing({ years, yearProgress, variant, ariaLabel }: TenureRingProps) {
  const gradientId = useId();
  const reducedMotion = useReducedMotion();

  const { SIZE, STROKE_WIDTH, RADIUS, CIRCUMFERENCE } = CAREER_CLOCK_RING_CONFIG;
  const center = SIZE / 2;
  const clamped = Math.min(1, Math.max(0, yearProgress));
  const dashOffset = CIRCUMFERENCE * (1 - clamped);
  const percent = Math.round(clamped * 100);

  const fromColor = variant === 'total' ? 'var(--accent-from)' : 'var(--clock-relevant-from)';
  const toColor = variant === 'total' ? 'var(--accent-to)' : 'var(--clock-relevant-to)';

  return (
    <div
      role="img"
      aria-label={`${ariaLabel}: ${years} ${years === 1 ? 'year' : 'years'}, ${percent}% toward next year`}
      className="relative flex h-44 w-44 items-center justify-center"
    >
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="-rotate-90 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={fromColor} />
            <stop offset="100%" stopColor={toColor} />
          </linearGradient>
        </defs>

        {/* Subtle track ring */}
        <circle
          cx={center}
          cy={center}
          r={RADIUS}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={STROKE_WIDTH}
        />

        {/* Animated progress arc */}
        <motion.circle
          cx={center}
          cy={center}
          r={RADIUS}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          initial={reducedMotion ? { strokeDashoffset: dashOffset } : { strokeDashoffset: CIRCUMFERENCE }}
          whileInView={{ strokeDashoffset: dashOffset }}
          viewport={{ once: true, amount: 0.4 }}
          transition={
            reducedMotion
              ? { duration: 0.05 }
              : { duration: 1.15, ease: [0.16, 1, 0.3, 1] }
          }
        />
      </svg>

      {/* Center year readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tabular-numerals text-5xl font-extrabold leading-none tracking-tight text-[var(--text-primary)]">
          {years}
        </span>
        <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)]">
          {years === 1 ? 'Year' : 'Years'}
        </span>
        <span className="tabular-numerals mt-1 text-[11px] font-medium text-[var(--text-secondary)]">
          {percent}% to yr {years + 1}
        </span>
      </div>
    </div>
  );
}
