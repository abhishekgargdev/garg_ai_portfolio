'use client';

import { useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import { Expand, ImageIcon } from 'lucide-react';
import { IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { JOURNEY_MILESTONE_META } from '@/constants/journey';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { cn } from '@/lib/utils';
import { MilestoneBadge } from '@/components/public/journey/milestone-badge';
import type { JourneyItemData } from '@/types/journey';

interface JourneyCardProps {
  item: JourneyItemData;
  side: 'left' | 'right';
  onOpenLightbox: (item: JourneyItemData) => void;
}

/**
 * Alternating timeline card displaying period, milestone icon badge, sanitized markdown story,
 * unboxed typographic tags, and an optional thumbnail that opens the fullscreen lightbox.
 */
export function JourneyCard({ item, side, onOpenLightbox }: JourneyCardProps) {
  const reduced = usePrefersReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);

  const meta = JOURNEY_MILESTONE_META[item.milestoneType];
  const hasImage = Boolean(item.image?.url);
  const imageSrc = item.image?.url
    ? isCloudinaryUrl(item.image.url)
      ? buildCloudinaryImageUrl(item.image.url, { width: 960, quality: 'auto', format: 'auto' })
      : item.image.url
    : '';

  const initialX = side === 'left' ? -28 : 28;

  const handleCardActivate = () => {
    if (hasImage) {
      onOpenLightbox(item);
    }
  };

  return (
    <motion.article
      initial={reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: initialX }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'group relative surface-glass rounded-[var(--radius-xl)] p-5 sm:p-6 transition-colors duration-200',
        hasImage &&
          'cursor-pointer hover:border-[var(--accent-solid)]/50 focus-within:ring-2 focus-within:ring-[var(--accent-solid)]/50',
      )}
      onClick={hasImage ? handleCardActivate : undefined}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <MilestoneBadge type={item.milestoneType} />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              <span>{item.period}</span>
              <span aria-hidden="true" className="mx-1.5">
                ·
              </span>
              <span className="text-[var(--text-secondary)]">{meta.label}</span>
            </p>
            <h3 className="mt-1 text-base font-semibold leading-snug text-[var(--text-primary)] sm:text-lg [text-wrap:balance]">
              {item.title}
            </h3>
          </div>
        </div>
      </div>

      <div className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)] [&_p+p]:mt-2.5 [&_strong]:font-semibold [&_strong]:text-[var(--text-primary)] [&_em]:text-[var(--text-muted)] [&_a]:text-[var(--accent-solid)] [&_a]:underline [&_a]:underline-offset-4">
        <Markdown
          components={{
            a: ({ href, children }) =>
              isSafeHttpUrl(href) ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                >
                  {children}
                </a>
              ) : (
                <span>{children}</span>
              ),
          }}
        >
          {item.story}
        </Markdown>
      </div>

      {hasImage && item.image && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox(item);
          }}
          aria-label={`Open full-size image for ${item.title}`}
          className="relative mt-5 block w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
        >
          <div className="relative aspect-video w-full overflow-hidden">
            {imageFailed ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[var(--bg-elevated)] to-[var(--bg-surface)] px-4 text-center">
                <ImageIcon className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
                <span className="text-xs text-[var(--text-muted)]">{item.image.alt}</span>
              </div>
            ) : (
              <Image
                src={imageSrc}
                alt={item.image.alt}
                fill
                sizes="(max-width: 768px) 100vw, 45vw"
                placeholder="blur"
                blurDataURL={IMAGE_BLUR_DATA_URL}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050A14]/75 via-transparent to-transparent" />
            <div className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[#050A14]/80 px-2.5 py-1 text-xs font-medium text-slate-100 backdrop-blur-sm">
              <Expand className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
              <span>View photo</span>
            </div>
          </div>
        </button>
      )}

      {item.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
          {item.tags.map((tag, idx) => (
            <span key={`${item.id}-${tag}`} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{tag}</span>
            </span>
          ))}
        </div>
      )}
    </motion.article>
  );
}
