'use client';

import { createElement, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, SearchX, X } from 'lucide-react';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import {
  getTotalSkillCount,
  searchSkillsAcrossCategories,
  sortSkillCategories,
} from '@/lib/skills';
import { resolveSkillCategoryIcon } from '@/lib/skill-icons';
import { Button, EmptyState, Input, SectionHeader } from '@/components/ui';
import { SkillCard } from '@/components/public/skills/skill-card';
import { SkillsCategoryNav } from '@/components/public/skills/skills-category-nav';
import type { SkillCategoryData } from '@/types/skills';

export interface SkillsSectionProps {
  categories: SkillCategoryData[];
}

/**
 * Public Toolkit (Skills) section featuring a cross-category search box,
 * desktop vertical category list / mobile snap pill row, and animated 2/3/5-column skill grid.
 */
export function SkillsSection({ categories }: SkillsSectionProps) {
  const reduced = usePrefersReducedMotion();
  const orderedCategories = useMemo(() => sortSkillCategories(categories), [categories]);
  const [selectedId, setSelectedId] = useState<string>(orderedCategories[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');

  const activeCategory = useMemo(() => {
    return (
      orderedCategories.find((category) => category.id === selectedId) ?? orderedCategories[0]
    );
  }, [orderedCategories, selectedId]);

  const trimmedQuery = searchQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  const searchMatches = useMemo(
    () => (isSearching ? searchSkillsAcrossCategories(orderedCategories, trimmedQuery) : []),
    [isSearching, orderedCategories, trimmedQuery],
  );

  const totalSkills = useMemo(() => getTotalSkillCount(orderedCategories), [orderedCategories]);

  if (orderedCategories.length === 0 || !activeCategory) {
    return null;
  }

  return (
    <section
      id="skills"
      aria-labelledby="skills-heading"
      className="relative border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div id="skills-heading">
            <SectionHeader
              eyebrow="Toolkit"
              title="Engineering Stack & AI Tooling"
              subtitle="Languages, frameworks, data layers, cloud reliability, and LLM production systems I ship with every day."
            />
          </div>

          <div className="w-full md:max-w-sm">
            <label htmlFor="skills-search-input" className="sr-only">
              Search skills across all categories
            </label>
            <Input
              id="skills-search-input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={`Search ${totalSkills} skills across ${orderedCategories.length} categories...`}
              leftAdornment={<Search className="h-4 w-4" aria-hidden="true" />}
              rightAdornment={
                isSearching ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear skill search"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          </div>
        </div>

        {isSearching ? (
          <div className="space-y-5" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <p className="tabular-numerals">
                Showing{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  {searchMatches.length}
                </span>{' '}
                {searchMatches.length === 1 ? 'skill' : 'skills'} matching &ldquo;{trimmedQuery}
                &rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="font-medium text-[var(--accent-solid)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]"
              >
                Reset search
              </button>
            </div>

            {searchMatches.length === 0 ? (
              <EmptyState
                icon={<SearchX className="h-6 w-6" aria-hidden="true" />}
                title="No matching skills found"
                description={`No technologies matched "${trimmedQuery}". Try searching for TypeScript, Next.js, Redis, AWS, or Claude.`}
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSearchQuery('')}
                  >
                    Clear search
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                {searchMatches.map((match, idx) => (
                  <SkillCard
                    key={`${match.categoryId}-${match.skill.name}`}
                    skill={match.skill}
                    index={idx}
                    categoryLabel={match.categoryName}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-4 xl:col-span-3">
              <SkillsCategoryNav
                categories={orderedCategories}
                activeId={activeCategory.id}
                onSelect={setSelectedId}
              />
            </div>

            <div className="lg:col-span-8 xl:col-span-9">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCategory.id}
                  id={`skills-panel-${activeCategory.id}`}
                  role="tabpanel"
                  aria-labelledby={`skills-tab-desktop-${activeCategory.id}`}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -8 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }
                  }
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                    <div className="flex items-center gap-2.5">
                      {createElement(resolveSkillCategoryIcon(activeCategory.icon), {
                        className: 'h-4 w-4 text-[var(--accent-solid)]',
                        'aria-hidden': true,
                      })}
                      <h3 className="text-base font-semibold text-[var(--text-primary)]">
                        {activeCategory.name}
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] tabular-numerals">
                      {activeCategory.skills.length}{' '}
                      {activeCategory.skills.length === 1 ? 'skill' : 'skills'} · Hover any card for
                      years used
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                    {activeCategory.skills.map((skill, index) => (
                      <SkillCard
                        key={`${activeCategory.id}-${skill.name}`}
                        skill={skill}
                        index={index}
                      />
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
