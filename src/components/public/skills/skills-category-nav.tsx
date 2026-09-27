'use client';

import { useRef, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { resolveSkillCategoryIcon } from '@/lib/skill-icons';
import { cn } from '@/lib/utils';
import type { SkillCategoryData } from '@/types/skills';

export interface SkillsCategoryNavProps {
  categories: SkillCategoryData[];
  activeId: string;
  onSelect: (categoryId: string) => void;
}

/**
 * Responsive category selector for the Toolkit section.
 * - Desktop (`lg:`): vertical tab list with count badges and a sliding `layoutId` teal indicator.
 * - Mobile (`< lg`): horizontally scrollable snap pill row with 44px minimum touch targets.
 */
export function SkillsCategoryNav({
  categories,
  activeId,
  onSelect,
}: SkillsCategoryNavProps) {
  const reduced = usePrefersReducedMotion();
  const desktopButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
    orientation: 'vertical' | 'horizontal',
  ) => {
    const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
    const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
    let targetIndex: number | null = null;

    if (event.key === nextKey) {
      targetIndex = (index + 1) % categories.length;
    } else if (event.key === prevKey) {
      targetIndex = (index - 1 + categories.length) % categories.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = categories.length - 1;
    }

    if (targetIndex === null) return;
    event.preventDefault();
    const nextCategory = categories[targetIndex];
    if (!nextCategory) return;
    onSelect(nextCategory.id);
    const refPool = orientation === 'vertical' ? desktopButtonRefs.current : mobileButtonRefs.current;
    refPool[targetIndex]?.focus();
  };

  return (
    <>
      {/* Mobile & Tablet: horizontally scrollable snap pill row */}
      <div className="lg:hidden">
        <div
          role="tablist"
          aria-label="Skill categories"
          aria-orientation="horizontal"
          className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {categories.map((category, index) => {
            const isActive = category.id === activeId;
            const CategoryIcon = resolveSkillCategoryIcon(category.icon);

            return (
              <button
                key={category.id}
                ref={(el) => {
                  mobileButtonRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`skills-tab-mobile-${category.id}`}
                aria-selected={isActive}
                aria-controls={`skills-panel-${category.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelect(category.id)}
                onKeyDown={(e) => handleKeyDown(e, index, 'horizontal')}
                className={cn(
                  'relative inline-flex min-h-[44px] shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="skills-active-pill-mobile"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 34 }
                    }
                    className="absolute inset-0 rounded-full border border-[var(--accent-solid)]/50 bg-[var(--accent-soft)] shadow-[var(--shadow-glow)]"
                  />
                )}
                <CategoryIcon
                  className={cn(
                    'relative z-10 h-3.5 w-3.5 shrink-0',
                    isActive ? 'text-[var(--accent-solid)]' : 'text-[var(--text-muted)]',
                  )}
                  aria-hidden={true}
                />
                <span className="relative z-10">{category.name}</span>
                <span
                  className={cn(
                    'relative z-10 tabular-numerals text-[11px]',
                    isActive ? 'text-[var(--accent-solid)]' : 'text-[var(--text-muted)]',
                  )}
                >
                  {category.skills.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop: vertical category rail with sliding layoutId teal indicator */}
      <aside className="hidden lg:block">
        <div
          role="tablist"
          aria-label="Skill categories"
          aria-orientation="vertical"
          className="space-y-1.5 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-2.5 backdrop-blur-md"
        >
          {categories.map((category, index) => {
            const isActive = category.id === activeId;
            const CategoryIcon = resolveSkillCategoryIcon(category.icon);

            return (
              <button
                key={category.id}
                ref={(el) => {
                  desktopButtonRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`skills-tab-desktop-${category.id}`}
                aria-selected={isActive}
                aria-controls={`skills-panel-${category.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelect(category.id)}
                onKeyDown={(e) => handleKeyDown(e, index, 'vertical')}
                className={cn(
                  'relative flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[var(--radius-md)] px-3.5 py-2.5 text-left text-sm transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                  isActive
                    ? 'font-semibold text-[var(--text-primary)]'
                    : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="skills-active-pill-desktop"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 34 }
                    }
                    className="absolute inset-0 rounded-[var(--radius-md)] border border-[var(--accent-solid)]/45 bg-[var(--accent-soft)] shadow-[var(--shadow-glow)]"
                  />
                )}

                {isActive && (
                  <motion.span
                    layoutId="skills-active-bar-desktop"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 36 }
                    }
                    className="absolute top-2 bottom-2 left-1 w-1 rounded-full bg-accent-gradient"
                  />
                )}

                <span className="relative z-10 flex min-w-0 items-center gap-2.5 pl-1">
                  <CategoryIcon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors duration-150',
                      isActive ? 'text-[var(--accent-solid)]' : 'text-[var(--text-muted)]',
                    )}
                    aria-hidden={true}
                  />
                  <span className="truncate">{category.name}</span>
                </span>

                <span
                  className={cn(
                    'relative z-10 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-numerals',
                    isActive
                      ? 'bg-[var(--accent-solid)]/15 text-[var(--accent-solid)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]',
                  )}
                >
                  {category.skills.length}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}
