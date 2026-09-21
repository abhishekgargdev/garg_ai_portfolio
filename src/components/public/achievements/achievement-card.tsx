'use client';

import { ArrowUpRight, Trophy } from 'lucide-react';
import { ACHIEVEMENT_CATEGORY_LABELS } from '@/constants/credentials';
import { formatMonthYear } from '@/lib/career-clock';
import { parseMetricForCountUp } from '@/lib/credentials';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { CountUp } from '@/components/motion';
import type { AchievementItemData } from '@/types/credentials';

interface AchievementCardProps {
  item: AchievementItemData;
  animateCount?: boolean;
}

/**
 * Achievement showcase card highlighting a CountUp metric, category/date metadata,
 * description, and optional safe reference link.
 */
export function AchievementCard({ item, animateCount = true }: AchievementCardProps) {
  const parsedMetric = item.metric ? parseMetricForCountUp(item.metric.value) : null;
  const hasLink = isSafeHttpUrl(item.link);

  return (
    <article className="flex h-full flex-col justify-between rounded-[var(--radius-xl)] surface-glass p-6 transition-colors duration-200 hover:border-[var(--accent-solid)]/50">
      <div>
        <div className="flex items-start justify-between gap-4">
          {item.metric ? (
            <div>
              <p className="text-3xl font-bold tracking-tight text-accent-gradient tabular-nums sm:text-4xl">
                {animateCount && parsedMetric?.numeric !== null && parsedMetric ? (
                  <CountUp
                    to={parsedMetric.numeric}
                    prefix={parsedMetric.prefix}
                    suffix={parsedMetric.suffix}
                  />
                ) : (
                  item.metric.value
                )}
              </p>
              <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                {item.metric.label}
              </p>
            </div>
          ) : (
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <Trophy className="h-5 w-5" aria-hidden="true" />
            </span>
          )}

          <span className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
            {ACHIEVEMENT_CATEGORY_LABELS[item.category]} · {formatMonthYear(item.date)}
          </span>
        </div>

        <h3 className="mt-5 text-base font-semibold leading-snug text-[var(--text-primary)] [text-wrap:balance]">
          {item.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          {item.description}
        </p>
      </div>

      {hasLink && (
        <div className="mt-5 border-t border-[var(--border-subtle)] pt-3">
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-solid)] hover:underline underline-offset-4"
          >
            <span>View details</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      )}
    </article>
  );
}
