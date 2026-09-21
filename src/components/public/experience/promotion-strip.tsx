import { TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ExperiencePromotion } from '@/types/credentials';

interface PromotionStripProps {
  promotions: ExperiencePromotion[];
}

/**
 * Compact stepped career-progression strip displaying internal promotions
 * (e.g. 5 levels from Intern to Senior Software Engineer L1).
 */
export function PromotionStrip({ promotions }: PromotionStripProps) {
  if (promotions.length === 0) return null;

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-4">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--accent-solid)]">
        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Career Progression ({promotions.length} levels)
        </span>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 md:grid-cols-5">
        {promotions.map((step, idx) => {
          const isFinal = idx === promotions.length - 1;
          return (
            <li key={`${step.level}-${idx}`} className="relative flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums',
                    isFinal
                      ? 'bg-accent-gradient text-[#050A14]'
                      : 'border border-[var(--accent-solid)]/40 bg-[var(--accent-soft)] text-[var(--accent-solid)]',
                  )}
                >
                  {idx + 1}
                </span>
                {idx < promotions.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="hidden h-px flex-1 bg-gradient-to-r from-[var(--accent-solid)]/50 to-[var(--border-subtle)] md:block"
                  />
                )}
              </div>
              <p className="text-xs font-semibold leading-tight text-[var(--text-primary)]">
                {step.level}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] tabular-nums">{step.date}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
