'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, List } from 'lucide-react';
import type { ArticleTocHeading } from '@/constants/articles';
import { cn } from '@/lib/utils';

export interface ArticleTocProps {
  headings: ArticleTocHeading[];
}

/**
 * Sticky scroll-spy Table of Contents for desktop and collapsible drawer-style block on mobile.
 */
export function ArticleToc({ headings }: ArticleTocProps) {
  const [activeId, setActiveId] = useState<string>(headings[0]?.id ?? '');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (headings.length === 0 || typeof window === 'undefined') return;

    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target.id) {
          setActiveId(visible.target.id);
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0.1 },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [headings]);

  if (headings.length === 0) return null;

  const listMarkup = (
    <ul className="space-y-1.5 border-l border-[var(--border-subtle)] pl-3">
      {headings.map((heading) => {
        const isActive = activeId === heading.id;
        return (
          <li key={heading.id} className={heading.level === 3 ? 'pl-3' : undefined}>
            <a
              href={`#${heading.id}`}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'block rounded-[var(--radius-sm)] py-1 text-xs leading-snug transition-colors',
                isActive
                  ? 'font-semibold text-[var(--accent-solid)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {heading.text}
            </a>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {/* Mobile collapsible TOC */}
      <div className="surface-glass rounded-[var(--radius-lg)] p-4 xl:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="flex w-full items-center justify-between text-sm font-semibold text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-2">
            <List className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
            Table of Contents
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--text-muted)] transition-transform duration-200',
              mobileOpen && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
        {mobileOpen && <div className="mt-3 pt-2 border-t border-[var(--border-subtle)]">{listMarkup}</div>}
      </div>

      {/* Desktop sticky sidebar TOC */}
      <aside
        aria-label="Table of contents"
        className="hidden xl:block"
      >
        <div className="sticky top-28 surface-glass rounded-[var(--radius-xl)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            <List className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
            On this page
          </div>
          {listMarkup}
        </div>
      </aside>
    </>
  );
}
