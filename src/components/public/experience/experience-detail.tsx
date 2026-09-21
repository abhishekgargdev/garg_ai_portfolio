'use client';

import { motion } from 'motion/react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
} from 'lucide-react';
import { EMPLOYMENT_TYPE_LABELS } from '@/constants/credentials';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { formatDateRange, formatExperienceDuration } from '@/lib/credentials';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { PromotionStrip } from '@/components/public/experience/promotion-strip';
import { TechIcon } from '@/components/public/experience/tech-icon';
import type { ExperienceItemData } from '@/types/credentials';

interface ExperienceDetailProps {
  item: ExperienceItemData;
  referenceDateIso: string;
}

/**
 * Right-hand master-detail panel (and mobile accordion body) showing role metadata,
 * auto-computed tenure duration, stepped promotions, staggered bullets, and key technologies.
 */
export function ExperienceDetail({ item, referenceDateIso }: ExperienceDetailProps) {
  const reduced = usePrefersReducedMotion();
  const isCurrent = item.end === null;
  const dateRange = formatDateRange(item.start, item.end);
  const durationLabel = formatExperienceDuration(
    item.start,
    item.end,
    new Date(referenceDateIso),
  );
  const hasCompanyUrl = isSafeHttpUrl(item.companyUrl);

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {item.role}
          </h3>
          {isCurrent && (
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                {!reduced && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span>Present</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
            <Building2 className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            {hasCompanyUrl ? (
              <a
                href={item.companyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[var(--accent-solid)] transition-colors"
              >
                <span>{item.company}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              </a>
            ) : (
              <span>{item.company}</span>
            )}
          </span>

          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{item.location}</span>
          </span>

          <span className="text-xs text-[var(--text-muted)]">
            {EMPLOYMENT_TYPE_LABELS[item.employmentType]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--text-muted)] tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
            <span>{dateRange}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-medium text-[var(--accent-solid)]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            <span>{durationLabel}</span>
          </span>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
        {item.summary}
      </p>

      {item.promotions.length > 0 && <PromotionStrip promotions={item.promotions} />}

      <ul className="space-y-3" aria-label={`Key achievements at ${item.company}`}>
        {item.achievements.map((bullet, idx) => (
          <motion.li
            key={`${item.id}-ach-${idx}`}
            initial={reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{
              duration: reduced ? 0 : 0.3,
              delay: reduced ? 0 : idx * 0.055,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-secondary)]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-solid)]"
              aria-hidden="true"
            />
            <span>{bullet}</span>
          </motion.li>
        ))}
      </ul>

      {item.technologies.length > 0 && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
          <p className="text-xs font-semibold tracking-wider text-[var(--text-muted)]">
            KEY TECHNOLOGIES
          </p>
          <div className="flex flex-wrap gap-2">
            {item.technologies.map((tech) => (
              <span
                key={`${item.id}-${tech.name}`}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
              >
                <TechIcon iconKey={tech.iconKey} className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
                <span>{tech.name}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
