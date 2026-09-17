'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { ImageIcon, X } from 'lucide-react';
import { IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { JOURNEY_MILESTONE_META } from '@/constants/journey';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import type { JourneyItemData } from '@/types/journey';

interface JourneyLightboxProps {
  item: JourneyItemData | null;
  onClose: () => void;
}

/**
 * Fullscreen accessible lightbox modal for inspecting a Journey milestone's image.
 */
export function JourneyLightbox({ item, onClose }: JourneyLightboxProps) {
  const reduced = usePrefersReducedMotion();
  const [failedId, setFailedId] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [item, onClose]);

  const image = item?.image;
  const imageSrc = image?.url
    ? isCloudinaryUrl(image.url)
      ? buildCloudinaryImageUrl(image.url, { width: 1600, quality: 'auto', format: 'auto' })
      : image.url
    : '';
  const hasFailed = Boolean(item && failedId === item.id);

  return (
    <AnimatePresence>
      {item && image && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo lightbox: ${item.title}`}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#050A14]/88 backdrop-blur-md"
          />

          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-4xl overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  <span>{item.period}</span>
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                  <span>{JOURNEY_MILESTONE_META[item.milestoneType].label}</span>
                </p>
                <h3 className="mt-0.5 truncate text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                  {item.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close lightbox"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative aspect-[16/10] w-full bg-[#050A14]">
              {hasFailed ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <ImageIcon className="h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="text-sm text-[var(--text-muted)]">{image.alt}</p>
                </div>
              ) : (
                <Image
                  src={imageSrc}
                  alt={image.alt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 896px"
                  placeholder="blur"
                  blurDataURL={IMAGE_BLUR_DATA_URL}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedId(item.id)}
                  className="object-contain"
                />
              )}
            </div>

            {(image.caption || image.alt) && (
              <div className="border-t border-[var(--border-subtle)] px-5 py-3.5 sm:px-6">
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {image.caption || image.alt}
                </p>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
