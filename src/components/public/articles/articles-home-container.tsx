'use client';

import Link from 'next/link';
import { ArrowRight, FileText, Rss } from 'lucide-react';
import { API_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { ArticleCard } from '@/components/public/articles/article-card';
import {
  ArticlesHomeSkeleton,
  Button,
  EmptyState,
  ErrorState,
  SectionHeader,
} from '@/components/ui';
import type { ArticleData, ArticleFilterFacets } from '@/types/articles';

interface ArticlesApiResponse {
  items: ArticleData[];
  facets: ArticleFilterFacets;
}

export interface ArticlesHomeContainerProps {
  initialItems?: ArticleData[];
  totalCount?: number;
}

/**
 * Home page Articles preview section: renders the 3 latest articles with a featured
 * large primary card on the left and 2 stacked cards on the right.
 */
export function ArticlesHomeContainer({
  initialItems,
  totalCount,
}: ArticlesHomeContainerProps) {
  const { data, error, isLoading, mutate } = useApi<ArticlesApiResponse>(
    `${API_ROUTES.PUBLIC_ARTICLES}?limit=3&page=1`,
    {
      fallbackData: initialItems
        ? {
            data: { items: initialItems, facets: { tags: [], categories: [] } },
            meta: { total: totalCount ?? initialItems.length },
          }
        : undefined,
      revalidateOnMount: !initialItems,
      silentError: Boolean(initialItems),
    },
  );

  const items = data?.items ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return (
      <section id="articles" className="border-t border-[var(--border-subtle)]">
        <ArticlesHomeSkeleton />
      </section>
    );
  }

  if (error && items.length === 0) {
    return (
      <section
        id="articles"
        className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
      >
        <div className="container-page">
          <ErrorState
            title="Could not load articles"
            description={error.message}
            onRetry={() => void mutate()}
          />
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section
        id="articles"
        className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
      >
        <div className="container-page space-y-8">
          <SectionHeader
            eyebrow="WRITING & NOTES"
            title="Technical Articles"
            subtitle="Engineering deep dives on AI systems, Next.js, TypeScript, and scalable backend architecture."
          />
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Articles coming soon"
            description="No technical articles have been published yet. Check back soon or subscribe via RSS."
            action={
              <Link href={PUBLIC_ROUTES.RSS} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" leftIcon={<Rss className="h-4 w-4" />}>
                  RSS Feed
                </Button>
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  const [featuredArticle, ...secondaryArticles] = items.slice(0, 3);

  return (
    <section
      id="articles"
      aria-labelledby="articles-heading"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeader
            eyebrow="WRITING & LINKEDIN ARTICLES"
            title="Latest Technical Articles"
            subtitle="Architecture notes, production LLM engineering lessons, and full-stack deep dives."
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={PUBLIC_ROUTES.RSS}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Subscribe via RSS feed"
              className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--accent-solid)]"
            >
              <Rss className="h-4 w-4 text-[var(--accent-solid)]" aria-hidden="true" />
              RSS
            </a>
            <Link href={PUBLIC_ROUTES.ARTICLES}>
              <Button
                variant="outline"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                All Articles
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-7">
            <ArticleCard article={featuredArticle} featured index={0} />
          </div>

          {secondaryArticles.length > 0 && (
            <div className="grid gap-6 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
              {secondaryArticles.map((article, idx) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  index={idx + 1}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
