'use client';

import { motion } from 'motion/react';
import {
  BEYOND_CATEGORY_META,
  type BeyondCategory,
  type BeyondFilterValue,
} from '@/constants/beyond';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

interface BeyondFilterBarProps {
  active: BeyondFilterValue;
  totalCount: number;
  categoryCounts: Array<{ category: BeyondCategory; count: number }>;
  onChange: (value: BeyondFilterValue) => void;
}

/**
 * Interactive category filter bar with a shared-layout animated active indicator.
 * Keeps labels single-line with >= 44px touch height on mobile.
 */
export function BeyondFilterBar({
  active,
  totalCount,
  categoryCounts,
  onChange,
}: BeyondFilterBarProps) {
  const reduced = usePrefersReducedMotion();

  const options: Array<{ value: BeyondFilterValue; label: string; count: number }> = [
    { value: 'all', label: 'All', count: totalCount },
    ...categoryCounts.map(({ category, count }) => ({
      value: category,
      label: BEYOND_CATEGORY_META[category].label,
      count,
    })),
  ];

  return (
    <div
      role="group"
      aria-label="Filter personal interests by category"
      className="flex flex-wrap items-center gap-2"
    >
      {options.map((option) => {
        const isActive = active === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-[var(--radius-md)] border px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer',
              isActive
                ? 'border-transparent text-[#050A14]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)] hover:border-[var(--accent-solid)]/40 hover:text-[var(--text-primary)]',
            )}
          >
            {isActive && (
              <motion.span
                layoutId="beyond-active-filter"
                transition={
                  reduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 360, damping: 30 }
                }
                className="absolute inset-0 rounded-[var(--radius-md)] bg-accent-gradient"
              />
            )}
            <span className="relative z-10">{option.label}</span>
            <span
              className={cn(
                'relative z-10 text-[11px] tabular-nums',
                isActive ? 'text-[#050A14]/80' : 'text-[var(--text-muted)]',
              )}
            >
              {option.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
