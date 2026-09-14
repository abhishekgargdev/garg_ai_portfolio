'use client';

import { formatMonthYear, type TenureBreakdown } from '@/lib/career-clock';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui';
import { TenureRing } from '@/components/public/career-clock/tenure-ring';
import { DigitTiles } from '@/components/public/career-clock/digit-tiles';

interface TenureCardProps {
  eyebrow: string;
  title: string;
  tenure: TenureBreakdown;
  fallbackStartDate?: string;
  variant: 'total' | 'relevant';
}

/**
 * Single live tenure display card featuring eyebrow, title, period summary subtitle,
 * animated SVG progress ring, and five tabular-numeral digit tiles.
 */
export function TenureCard({
  eyebrow,
  title,
  tenure,
  fallbackStartDate,
  variant,
}: TenureCardProps) {
  const sinceLabel = formatMonthYear(tenure.earliestStart ?? fallbackStartDate ?? null);
  const periodWord = tenure.periodCount === 1 ? 'period' : 'periods';
  const subtitle = sinceLabel
    ? `Across ${tenure.periodCount} ${periodWord}, since ${sinceLabel}`
    : `Across ${tenure.periodCount} ${periodWord}`;

  const dotColor =
    variant === 'total' ? 'bg-[var(--accent-solid)]' : 'bg-[var(--clock-relevant-from)]';
  const eyebrowColor =
    variant === 'total' ? 'text-[var(--accent-solid)]' : 'text-[var(--clock-relevant-from)]';

  return (
    <Card
      variant="glass"
      interactive
      className="flex flex-col items-center justify-between gap-6 p-6 sm:p-8"
    >
      <div className="space-y-1.5 text-center">
        <div
          className={cn(
            'inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em]',
            eyebrowColor,
          )}
        >
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span
              className={cn(
                'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
                dotColor,
              )}
            />
            <span className={cn('relative inline-flex h-2 w-2 rounded-full', dotColor)} />
          </span>
          <span>{eyebrow}</span>
        </div>

        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{subtitle}</p>
      </div>

      <TenureRing
        years={tenure.years}
        yearProgress={tenure.yearProgress}
        variant={variant}
        ariaLabel={title}
      />

      <DigitTiles
        months={tenure.months}
        days={tenure.days}
        hours={tenure.hours}
        minutes={tenure.minutes}
        seconds={tenure.seconds}
        variant={variant}
      />
    </Card>
  );
}
