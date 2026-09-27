'use client';

import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import {
  formatYearsUsed,
  getProficiencyLabel,
  getProficiencyPercent,
} from '@/lib/skills';
import { cn } from '@/lib/utils';
import { SkillIconTile } from '@/components/public/skills/skill-icon-tile';
import type { SkillItemData } from '@/types/skills';

export interface SkillCardProps {
  skill: SkillItemData;
  index: number;
  categoryLabel?: string;
}

/**
 * Individual Toolkit card displaying icon tile, skill name, animated proficiency bar,
 * and hover/focus reveal for years used with subtle lift and teal glow.
 */
export function SkillCard({ skill, index, categoryLabel }: SkillCardProps) {
  const reduced = usePrefersReducedMotion();
  const proficiencyPct = getProficiencyPercent(skill.level);
  const proficiencyLabel = getProficiencyLabel(skill.level);
  const yearsLabel = formatYearsUsed(skill.yearsUsed);
  const scaleTarget = proficiencyPct / 100;

  return (
    <motion.article
      tabIndex={0}
      aria-label={`${skill.name}, ${proficiencyLabel} proficiency, ${yearsLabel} experience${categoryLabel ? `, ${categoryLabel}` : ''}`}
      initial={reduced ? false : { opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={
        reduced
          ? { duration: 0 }
          : {
              duration: 0.24,
              delay: Math.min(index * 0.03, 0.28),
              ease: [0.16, 1, 0.3, 1],
            }
      }
      className={cn(
        'group relative flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-4 backdrop-blur-md transition-[transform,border-color,box-shadow,background-color] duration-200',
        'hover:-translate-y-1 hover:border-[var(--accent-solid)]/45 hover:bg-[var(--bg-elevated)]/95 hover:shadow-[var(--shadow-glow)]',
        'focus-visible:-translate-y-1 focus-visible:border-[var(--accent-solid)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)] focus-visible:shadow-[var(--shadow-glow)]',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <SkillIconTile iconKey={skill.iconKey} featured={skill.featured} />

        <span
          className={cn(
            'tabular-numerals text-xs font-medium text-[var(--accent-solid)] transition-opacity duration-200',
            'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-focus-visible:opacity-100',
          )}
        >
          {yearsLabel}
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="min-w-0 space-y-0.5">
          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {skill.name}
          </h3>
          {categoryLabel ? (
            <p className="truncate text-xs text-[var(--text-muted)]">{categoryLabel}</p>
          ) : (
            <p className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>{proficiencyLabel}</span>
              <span className="tabular-numerals sm:hidden">{yearsLabel}</span>
            </p>
          )}
        </div>

        <div
          role="progressbar"
          aria-label={`${skill.name} proficiency`}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={skill.level}
          aria-valuetext={`${proficiencyLabel} (${skill.level} of 5)`}
          className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"
        >
          {reduced ? (
            <div
              className="h-full w-full origin-left rounded-full bg-accent-gradient"
              style={{ transform: `scaleX(${scaleTarget})` }}
            />
          ) : (
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: scaleTarget }}
              transition={{
                duration: 0.45,
                delay: Math.min(0.08 + index * 0.03, 0.34),
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{ transformOrigin: 'left' }}
              className="h-full w-full rounded-full bg-accent-gradient"
            />
          )}
        </div>
      </div>
    </motion.article>
  );
}
