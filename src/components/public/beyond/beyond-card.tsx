'use client';

import { useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import { ImageIcon, Images, Star } from 'lucide-react';
import {
  BEYOND_CATEGORY_META,
  IMAGE_BLUR_DATA_URL,
} from '@/constants/beyond';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { cn } from '@/lib/utils';
import type { BeyondImage, BeyondItemData } from '@/types/beyond';

const ASPECT_CLASSES: Record<BeyondImage['aspectRatio'], string> = {
  portrait: 'aspect-[3/4]',
  landscape: 'aspect-[4/3]',
  square: 'aspect-square',
  wide: 'aspect-[16/10]',
};

interface BeyondCardProps {
  item: BeyondItemData;
  onSelect: (item: BeyondItemData) => void;
}

/**
 * Masonry photo card with lazy-loaded blur-up image, hover zoom, measured contrast scrim,
 * and Framer Motion layout transitions when filtering categories.
 */
export function BeyondCard({ item, onSelect }: BeyondCardProps) {
  const reduced = usePrefersReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);

  const cover = item.images[0];
  const categoryMeta = BEYOND_CATEGORY_META[item.category];
  const aspectClass = ASPECT_CLASSES[cover?.aspectRatio ?? 'landscape'];
  const imageSrc = cover?.url
    ? isCloudinaryUrl(cover.url)
      ? buildCloudinaryImageUrl(cover.url, { width: 900, quality: 'auto', format: 'auto' })
      : cover.url
    : '';

  return (
    <motion.div
      layout={!reduced}
      initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      transition={{ duration: reduced ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="mb-6 break-inside-avoid"
    >
      <button
        type="button"
        onClick={() => onSelect(item)}
        aria-label={`Open gallery for ${item.title} (${item.images.length} ${item.images.length === 1 ? 'photo' : 'photos'})`}
        className="group relative block w-full overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-left transition-colors duration-200 hover:border-[var(--accent-solid)]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
      >
        <div className={cn('relative w-full overflow-hidden bg-[var(--bg-elevated)]', aspectClass)}>
          {imageFailed || !cover ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0B1426] via-[#0F1E36] to-[#09272C] px-5 text-center">
              <ImageIcon className="h-7 w-7 text-teal-400/70" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-300">{item.title}</span>
            </div>
          ) : (
            <Image
              src={imageSrc}
              alt={cover.alt}
              fill
              loading="lazy"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              placeholder="blur"
              blurDataURL={IMAGE_BLUR_DATA_URL}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          )}

          {/* Measured scrim guarantees WCAG AA contrast for overlay typography */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050A14]/92 via-[#050A14]/40 to-transparent transition-opacity duration-300 group-hover:from-[#050A14]/95"
          />

          {/* Top subtle affordance indicators */}
          <div className="absolute top-3.5 right-3.5 left-3.5 flex items-center justify-between gap-2 text-xs text-slate-200">
            {item.featured ? (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[#050A14]/70 px-2 py-1 font-medium text-teal-300 backdrop-blur-sm">
                <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Featured</span>
              </span>
            ) : (
              <span />
            )}

            {item.images.length > 1 && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[#050A14]/75 px-2 py-1 font-medium text-slate-100 tabular-nums backdrop-blur-sm">
                <Images className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>{item.images.length}</span>
              </span>
            )}
          </div>

          {/* Bottom overlay copy */}
          <div className="absolute inset-x-0 bottom-0 p-5">
            <p className={cn('text-xs font-medium', categoryMeta.accentClass)}>
              {categoryMeta.label}
            </p>
            <h3 className="mt-1 text-base font-semibold leading-snug text-slate-50 sm:text-lg [text-wrap:balance]">
              {item.title}
            </h3>
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              {item.description}
            </p>
          </div>
        </div>
      </button>
    </motion.div>
  );
}
