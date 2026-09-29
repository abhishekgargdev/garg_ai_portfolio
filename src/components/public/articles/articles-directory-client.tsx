'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileSearch, Rss, Search, X } from 'lucide-react';
import { ARTICLES_DEFAULT_PAGE_SIZE } from '@/constants/articles';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { cn } from '@/lib/utils';
import { ArticleCard } from '@/components/public/articles/article-card';
import {
  ArticlesGridSkeleton,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  SectionHeader,
} from '@/components/ui';
import type { ArticleData, ArticleFilterFacets, PaginatedArticlesResult } from '@/types/articles';

interface ArticlesApiData {
  items: ArticleData[];
  facets: ArticleFilterFacets;
}

export interface ArticlesDirectoryClientProps {
  initialResult: PaginatedArticlesResult;
}

/**
 * Interactive `/articles` directory supporting live search, tag filter chips,
 * category filters, and pagination via `useApi`.
 */
export function ArticlesDirectoryClient({ initialResult }: ArticlesDirectoryClientProps) {
  const [searchInput, setSearchInput] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [page, setPage] = useState(1);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (searchInput.trim()) params.set('q', searchInput.trim());
    if (selectedTag) params.set('tag', selectedTag);
    if (selectedCategory) params.set('category', selectedCategory);
    params.set('page', String(page));
    params.set('limit', String(ARTICLES_DEFAULT_PAGE_SIZE));
    return params.toString();
  }, [searchInput, selectedTag, selectedCategory, page]);

  const isDefaultQuery =
    searchInput.trim() === '' && selectedTag === '' && selectedCategory === '' && page === 1;

  const { data, meta, error, isLoading, isValidating, mutate } = useApi<ArticlesApiData>(
    `${API_ROUTES.PUBLIC_ARTICLES}?${queryString}`,
    {
      fallbackData: isDefaultQuery
        ? {
            data: { items: initialResult.items, facets: initialResult.facets },
            meta: {
              page: initialResult.page,
              limit: initialResult.limit,
              total: initialResult.total,
              totalPages: initialResult.totalPages,
            },
          }
        : undefined,
      keepPreviousData: true,
    },
  );

  const items = data?.items ?? (isDefaultQuery ? initialResult.items : []);
  const facets = data?.facets ?? initialResult.facets;
  const total =
    typeof meta?.total === 'number'
      ? meta.total
      : isDefaultQuery
        ? initialResult.total
        : items.length;
  const totalPages =
    typeof meta?.totalPages === 'number'
      ? meta.totalPages
      : isDefaultQuery
        ? initialResult.totalPages
        : 1;
  const hasFilters = Boolean(searchInput.trim() || selectedTag || selectedCategory);

  const resetFilters = () => {
    setSearchInput('');
    setSelectedTag('');
    setSelectedCategory('');
    setPage(1);
  };

  return (
    <div className="container-page py-12 md:py-16 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href={PUBLIC_ROUTES.HOME}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-solid)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Portfolio
        </Link>

        <a
          href={PUBLIC_ROUTES.RSS}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)]"
        >
          <Rss className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
          Subscribe via RSS
        </a>
      </div>

      <SectionHeader
        eyebrow="TECHNICAL WRITING"
        title="Articles & Engineering Notes"
        subtitle="Long-form posts and LinkedIn write-ups on AI & LLM orchestration, Next.js App Router, TypeScript, and MongoDB."
      />

      {/* Search & Filter Toolbar */}
      <div className="surface-glass rounded-[var(--radius-xl)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder="Search articles by title, topic, or tag..."
              aria-label="Search articles"
              className="pl-10 pr-9"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('');
                setPage(1);
              }}
              className={cn(
                'h-10 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors',
                selectedCategory === ''
                  ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
              )}
            >
              All Topics
            </button>
            {facets.categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setSelectedCategory(selectedCategory === category ? '' : category);
                  setPage(1);
                }}
                className={cn(
                  'h-10 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors',
                  selectedCategory === category
                    ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                )}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {facets.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3.5">
            <span className="text-xs font-medium text-[var(--text-muted)] mr-1">Tags:</span>
            {facets.tags.map((tag) => {
              const active = selectedTag.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSelectedTag(active ? '' : tag);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={cn(
                    'min-h-[34px] rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-solid)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]',
                  )}
                >
                  #{tag}
                </button>
              );
            })}

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="ml-auto text-xs font-medium text-[var(--accent-solid)] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results Area */}
      {isLoading && items.length === 0 ? (
        <ArticlesGridSkeleton count={6} />
      ) : error && items.length === 0 ? (
        <ErrorState
          title="Unable to load articles"
          description={error.message}
          onRetry={() => void mutate()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileSearch className="h-6 w-6" />}
          title="No matching articles"
          description="Try broadening your search keyword or clearing active tag and topic filters."
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Reset all filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={cn('space-y-8 transition-opacity', isValidating && 'opacity-75')}>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((article, idx) => (
              <ArticleCard key={article.id} article={article} index={idx} />
            ))}
          </div>

          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPageChange={(nextPage) => {
              setPage(nextPage);
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
