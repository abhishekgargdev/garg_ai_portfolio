'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageIcon,
  X,
} from 'lucide-react';
import { BEYOND_CATEGORY_META, IMAGE_BLUR_DATA_URL } from '@/constants/beyond';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import {
  getNextGalleryIndexFromSwipe,
  isSafeHttpUrl,
  wrapGalleryIndex,
} from '@/lib/journey-beyond';
import { cn } from '@/lib/utils';
import type { BeyondItemData } from '@/types/beyond';

interface BeyondGalleryModalProps {
  item: BeyondItemData | null;
  onClose: () => void;
}

/**
 * Fullscreen modal gallery supporting desktop arrow-key navigation, Escape to close,
 * mobile horizontal swipe gestures, thumbnail switching, and safe external links.
 */
export function BeyondGalleryModal({ item, onClose }: BeyondGalleryModalProps) {
  const reduced = usePrefersReducedMotion();
  const [slideState, setSlideState] = useState<{ itemId: string; index: number }>({
    itemId: '',
    index: 0,
  });
  const [failedKeys, setFailedKeys] = useState<Record<string, boolean>>({});

  const activeItemId = item?.id ?? '';
  const totalImages = item?.images.length ?? 0;
  const activeIndex =
    activeItemId && slideState.itemId === activeItemId ? slideState.index : 0;

  const setActiveIndex = useCallback(
    (nextIndex: number) => {
      if (!activeItemId) return;
      setSlideState({ itemId: activeItemId, index: nextIndex });
    },
    [activeItemId],
  );

  const goStep = useCallback(
    (delta: number) => {
      if (totalImages <= 1 || !activeItemId) return;
      setSlideState((prev) => {
        const current = prev.itemId === activeItemId ? prev.index : 0;
        return {
          itemId: activeItemId,
          index: wrapGalleryIndex(current, delta, totalImages),
        };
      });
    },
    [totalImages, activeItemId],
  );

  useEffect(() => {
    if (!item) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goStep(-1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [item, onClose, goStep]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (totalImages <= 1) return;
    const nextIdx = getNextGalleryIndexFromSwipe(
      activeIndex,
      totalImages,
      info.offset.x,
      info.velocity.x,
    );
    if (nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }
  };

  const currentImage = item?.images[activeIndex] ?? item?.images[0];
  const currentKey = item && currentImage ? `${item.id}:${activeIndex}` : '';
  const currentSrc = currentImage?.url
    ? isCloudinaryUrl(currentImage.url)
      ? buildCloudinaryImageUrl(currentImage.url, { width: 1600, quality: 'auto', format: 'auto' })
      : currentImage.url
    : '';
  const hasLink = Boolean(item && isSafeHttpUrl(item.link));

  return (
    <AnimatePresence>
      {item && currentImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Gallery: ${item.title}`}
          className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#050A14]/90 backdrop-blur-md"
          />

          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  <span className={BEYOND_CATEGORY_META[item.category].accentClass}>
                    {BEYOND_CATEGORY_META[item.category].label}
                  </span>
                  {totalImages > 1 && (
                    <>
                      <span aria-hidden="true" className="mx-1.5">
                        ·
                      </span>
                      <span>
                        Photo {activeIndex + 1} of {totalImages}
                      </span>
                    </>
                  )}
                </p>
                <h3 className="mt-0.5 truncate text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                  {item.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close gallery"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Interactive swipeable media stage */}
            <div className="relative flex-1 overflow-hidden bg-[#050A14]">
              <motion.div
                key={currentKey}
                drag={totalImages > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.22}
                onDragEnd={handleDragEnd}
                initial={reduced ? { opacity: 1 } : { opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: -18 }}
                transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  'relative aspect-[16/10] w-full max-h-[58vh] select-none',
                  totalImages > 1 && 'cursor-grab active:cursor-grabbing',
                )}
              >
                {failedKeys[currentKey] ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center">
                    <ImageIcon className="h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
                    <p className="text-sm text-[var(--text-muted)]">{currentImage.alt}</p>
                  </div>
                ) : (
                  <Image
                    src={currentSrc}
                    alt={currentImage.alt}
                    fill
                    sizes="(max-width: 1024px) 100vw, 896px"
                    placeholder="blur"
                    blurDataURL={IMAGE_BLUR_DATA_URL}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() =>
                      setFailedKeys((prev) => ({ ...prev, [currentKey]: true }))
                    }
                    className="object-contain"
                  />
                )}
              </motion.div>

              {totalImages > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goStep(-1)}
                    aria-label="Previous photo"
                    className="absolute top-1/2 left-3 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#050A14]/75 text-slate-100 backdrop-blur-sm transition-colors hover:bg-[#050A14]/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goStep(1)}
                    aria-label="Next photo"
                    className="absolute top-1/2 right-3 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#050A14]/75 text-slate-100 backdrop-blur-sm transition-colors hover:bg-[#050A14]/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {/* Footer details + optional thumbnails */}
            <div className="space-y-4 overflow-y-auto border-t border-[var(--border-subtle)] px-5 py-4 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  {currentImage.caption && (
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {currentImage.caption}
                    </p>
                  )}
                  <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                    {item.description}
                  </p>
                </div>

                {hasLink && (
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--accent-solid)] whitespace-nowrap transition-colors hover:border-[var(--accent-solid)]/60 hover:bg-[var(--bg-elevated)]"
                  >
                    <span>Explore link</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              {totalImages > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {item.images.map((img, idx) => {
                    const thumbSrc = isCloudinaryUrl(img.url)
                      ? buildCloudinaryImageUrl(img.url, {
                          width: 160,
                          quality: 'auto',
                          format: 'auto',
                        })
                      : img.url;
                    const selected = idx === activeIndex;
                    return (
                      <button
                        key={`${item.id}-thumb-${idx}`}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`View photo ${idx + 1}: ${img.alt}`}
                        aria-current={selected ? 'true' : undefined}
                        className={cn(
                          'relative h-14 w-20 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                          selected
                            ? 'border-[var(--accent-solid)] ring-2 ring-[var(--accent-solid)]/35'
                            : 'border-[var(--border-subtle)] opacity-65 hover:opacity-100',
                        )}
                      >
                        <Image
                          src={thumbSrc}
                          alt={img.alt}
                          fill
                          sizes="80px"
                          referrerPolicy="no-referrer"
                          className="object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
