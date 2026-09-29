'use client';

import { useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Eye,
  Mail,
  Rss,
} from 'lucide-react';
import { IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { extractArticleHeadings, formatArticleDate } from '@/lib/articles';
import { buildCloudinaryImageUrl } from '@/lib/cloudinary-url';
import { ArticleCard } from '@/components/public/articles/article-card';
import { ArticleMarkdown } from '@/components/public/articles/article-markdown';
import { ArticleShareBar } from '@/components/public/articles/article-share-bar';
import { ArticleToc } from '@/components/public/articles/article-toc';
import { Badge, Button } from '@/components/ui';
import type { ArticleDetailPayload } from '@/types/articles';

export interface ArticleDetailViewProps {
  payload: ArticleDetailPayload;
  canonicalUrl: string;
}

/**
 * Full article reading experience: max-width 720px typography column, top scroll progress bar,
 * sticky TOC scroll-spy, syntax-highlighted Markdown, share & LinkedIn CTA, author card,
 * previous/next links, and related reading.
 */
export function ArticleDetailView({ payload, canonicalUrl }: ArticleDetailViewProps) {
  const { article, relatedArticles, previousArticle, nextArticle } = payload;
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  const headings = useMemo(
    () => extractArticleHeadings(article.contentMarkdown),
    [article.contentMarkdown],
  );

  const coverSrc = article.coverImage
    ? buildCloudinaryImageUrl(article.coverImage, { width: 1400 })
    : null;

  return (
    <>
      {/* Top Reading Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent pointer-events-none"
      >
        <motion.div
          style={{
            scaleX: reduced ? scrollYProgress : smoothProgress,
            transformOrigin: 'left',
          }}
          className="h-full w-full bg-accent-gradient"
        />
      </div>

      <article className="container-page py-10 md:py-16">
        {/* Top Breadcrumb */}
        <div className="mx-auto mb-8 flex max-w-[1060px] flex-wrap items-center justify-between gap-4">
          <Link
            href={PUBLIC_ROUTES.ARTICLES}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-solid)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All Articles
          </Link>

          <a
            href={PUBLIC_ROUTES.RSS}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-solid)]"
          >
            <Rss className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
            RSS Feed
          </a>
        </div>

        {/* Main 720px Reading Column + Sticky Desktop TOC */}
        <div className="mx-auto grid max-w-[1060px] gap-10 xl:grid-cols-[minmax(0,720px)_280px] xl:items-start xl:justify-between">
          <div className="mx-auto w-full max-w-[720px] space-y-8">
            <header className="space-y-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="accent">{article.category}</Badge>
                {article.tags.map((tag) => (
                  <Badge key={tag} variant="neutral">
                    #{tag}
                  </Badge>
                ))}
              </div>

              <h1
                className="font-bold tracking-tight text-[var(--text-primary)]"
                style={{ fontSize: 'var(--text-h1)', lineHeight: 1.18 }}
              >
                {article.title}
              </h1>

              <p className="text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                {article.excerpt}
              </p>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[var(--border-subtle)] py-3 text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
                  <time dateTime={article.publishedAt}>
                    {formatArticleDate(article.publishedAt)}
                  </time>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent-to)]" aria-hidden="true" />
                  {article.readingTime} min read
                </span>
                {article.views > 0 && (
                  <span className="inline-flex items-center gap-1.5 tabular-numerals">
                    <Eye className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                    {article.views.toLocaleString()} views
                  </span>
                )}
              </div>
            </header>

            {coverSrc && (
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]">
                <Image
                  src={coverSrc}
                  alt={article.title}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 720px"
                  placeholder="blur"
                  blurDataURL={IMAGE_BLUR_DATA_URL}
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
            )}

            {/* Mobile TOC sits neatly above body */}
            <div className="xl:hidden">
              <ArticleToc headings={headings} />
            </div>

            <ArticleShareBar
              title={article.title}
              articleUrl={canonicalUrl}
              linkedinUrl={article.linkedinUrl}
            />

            {/* Markdown Body */}
            <div className="pt-2">
              <ArticleMarkdown content={article.contentMarkdown} />
            </div>

            {/* Bottom Share & LinkedIn CTA */}
            <div className="pt-4">
              <ArticleShareBar
                title={article.title}
                articleUrl={canonicalUrl}
                linkedinUrl={article.linkedinUrl}
              />
            </div>

            {/* Author Box */}
            <section
              aria-label="About the author"
              className="surface-glass flex flex-col gap-4 rounded-[var(--radius-xl)] p-6 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-gradient text-base font-bold text-[var(--text-inverse)] shadow-[var(--shadow-sm)]">
                  AG
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-solid)]">
                    Written by
                  </p>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Abhishek Garg
                  </h2>
                  <p className="text-sm text-[var(--text-muted)]">
                    Senior AI &amp; Full Stack Engineer building production Next.js, TypeScript,
                    Node.js, MongoDB, and LLM systems.
                  </p>
                </div>
              </div>
              <Link href={PUBLIC_ROUTES.CONTACT} className="shrink-0">
                <Button variant="outline" size="sm" leftIcon={<Mail className="h-4 w-4" />}>
                  Get in touch
                </Button>
              </Link>
            </section>

            {/* Previous / Next Article Navigation */}
            {(previousArticle || nextArticle) && (
              <nav
                aria-label="Article navigation"
                className="grid gap-4 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-2"
              >
                {previousArticle ? (
                  <Link
                    href={PUBLIC_ROUTES.ARTICLE_DETAIL(previousArticle.slug)}
                    className="group surface-glass flex flex-col gap-1.5 rounded-[var(--radius-lg)] p-4 transition-colors hover:border-[var(--border-accent)]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                      <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
                      Previous article
                    </span>
                    <span className="line-clamp-2 text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-solid)]">
                      {previousArticle.title}
                    </span>
                  </Link>
                ) : (
                  <div />
                )}

                {nextArticle && (
                  <Link
                    href={PUBLIC_ROUTES.ARTICLE_DETAIL(nextArticle.slug)}
                    className="group surface-glass flex flex-col items-end gap-1.5 rounded-[var(--radius-lg)] p-4 text-right transition-colors hover:border-[var(--border-accent)]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                      Next article
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                    <span className="line-clamp-2 text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-solid)]">
                      {nextArticle.title}
                    </span>
                  </Link>
                )}
              </nav>
            )}
          </div>

          {/* Desktop Sticky TOC */}
          <ArticleToc headings={headings} />
        </div>

        {/* Related Articles */}
        {relatedArticles.length > 0 && (
          <section
            aria-labelledby="related-articles-heading"
            className="mx-auto mt-16 max-w-[1060px] space-y-6 border-t border-[var(--border-subtle)] pt-12"
          >
            <h2
              id="related-articles-heading"
              className="text-xl font-bold tracking-tight text-[var(--text-primary)]"
            >
              Related Articles
            </h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {relatedArticles.map((item, idx) => (
                <ArticleCard key={item.id} article={item} index={idx} />
              ))}
            </div>
          </section>
        )}
      </article>
    </>
  );
}
