'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Calendar, Clock, Linkedin } from 'lucide-react';
import { IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { formatArticleDate } from '@/lib/articles';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { cn, sanitizeUrl } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import type { ArticleData } from '@/types/articles';

export interface ArticleCardProps {
  article: ArticleData;
  featured?: boolean;
  index?: number;
}

/**
 * Reusable article preview card supporting both the large Home featured card
 * and standard grid/compact layouts.
 */
export function ArticleCard({ article, featured = false, index = 0 }: ArticleCardProps) {
  const reduced = usePrefersReducedMotion();
  const detailHref = PUBLIC_ROUTES.ARTICLE_DETAIL(article.slug);
  const rawCover = sanitizeUrl(article.coverImage) || '/images/article-llm-orchestration.jpg';
  const [coverState, setCoverState] = useState<{
    url: string;
    stage: 'transformed' | 'direct' | 'local';
  }>({ url: rawCover, stage: 'transformed' });

  const stage = coverState.url === rawCover ? coverState.stage : 'transformed';
  const coverSrc =
    stage === 'local'
      ? '/images/article-llm-orchestration.jpg'
      : stage === 'transformed' && isCloudinaryUrl(rawCover)
        ? buildCloudinaryImageUrl(rawCover, { width: featured ? 1200 : 800 })
        : rawCover;
  const hasLinkedIn = Boolean(article.linkedinUrl && isSafeHttpUrl(article.linkedinUrl));

  return (
    <motion.article
      initial={reduced ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.07, 0.25) }}
      className={cn(
        'group surface-glass flex h-full flex-col overflow-hidden rounded-[var(--radius-xl)] transition-all duration-300 hover:-translate-y-1 hover:border-[var(--border-accent)] hover:shadow-[var(--shadow-glow)]',
      )}
    >
      <Link
        href={detailHref}
        className={cn(
          'relative block w-full overflow-hidden bg-[var(--bg-elevated)]',
          featured ? 'aspect-[16/9]' : 'aspect-[16/10]',
        )}
        aria-label={`Read ${article.title}`}
      >
        <Image
          key={`${coverSrc}-${stage}`}
          src={coverSrc}
          alt={article.title}
          fill
          sizes={featured ? '(max-width: 1024px) 100vw, 58vw' : '(max-width: 768px) 100vw, 33vw'}
          unoptimized={coverSrc.startsWith('http')}
          placeholder="blur"
          blurDataURL={IMAGE_BLUR_DATA_URL}
          referrerPolicy="no-referrer"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          onError={() =>
            setCoverState({
              url: rawCover,
              stage:
                stage === 'transformed' && isCloudinaryUrl(rawCover)
                  ? 'direct'
                  : stage !== 'local' && rawCover !== '/images/article-llm-orchestration.jpg'
                    ? 'local'
                    : stage,
            })
          }
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[var(--bg-canvas)]/75 via-transparent to-transparent"
        />
        <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <Badge variant="accent" className="backdrop-blur-md">
            {article.category}
          </Badge>
          {hasLinkedIn && (
            <Badge variant="neutral" className="backdrop-blur-md">
              <Linkedin className="h-3 w-3 text-[var(--accent-to)]" aria-hidden="true" />
              LinkedIn
            </Badge>
          )}
        </div>
      </Link>

      <div className={cn('flex flex-1 flex-col justify-between gap-4', featured ? 'p-6 sm:p-7' : 'p-5')}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
              <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt)}</time>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-to)]" aria-hidden="true" />
              {article.readingTime} min read
            </span>
          </div>

          <h3
            className={cn(
              'font-semibold tracking-tight text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-solid)]',
              featured ? 'text-xl leading-snug sm:text-2xl' : 'text-lg leading-snug',
            )}
          >
            <Link href={detailHref} className="focus-visible:outline-none">
              {article.title}
            </Link>
          </h3>

          <p
            className={cn(
              'text-sm leading-relaxed text-[var(--text-secondary)]',
              featured ? 'line-clamp-3' : 'line-clamp-2',
            )}
          >
            {article.excerpt}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5 overflow-hidden">
            {article.tags.slice(0, featured ? 4 : 3).map((tag) => (
              <span
                key={tag}
                className="text-xs font-medium text-[var(--text-muted)]"
              >
                #{tag}
              </span>
            ))}
          </div>

          <Link
            href={detailHref}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent-solid)] transition-colors hover:text-[var(--accent-to)]"
          >
            Read article
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
