'use client';

import { createElement } from 'react';
import { resolveSkillIcon } from '@/lib/skill-icons';
import { cn } from '@/lib/utils';

export interface SkillIconTileProps {
  iconKey: string;
  featured?: boolean;
  className?: string;
}

/**
 * Renders the brand or domain icon for a skill inside a clean glass tile,
 * falling back to the generic chip icon when `iconKey` is unknown.
 */
export function SkillIconTile({ iconKey, featured = false, className }: SkillIconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border transition-colors duration-200',
        featured
          ? 'border-[var(--accent-solid)]/30 bg-[var(--accent-soft)] text-[var(--accent-solid)] group-hover:border-[var(--accent-solid)]/60'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] group-hover:border-[var(--accent-solid)]/40 group-hover:text-[var(--accent-solid)]',
        className,
      )}
    >
      {createElement(resolveSkillIcon(iconKey), {
        className: 'h-5 w-5',
        'aria-hidden': true,
      })}
    </span>
  );
}
