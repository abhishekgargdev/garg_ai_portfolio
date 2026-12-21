'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Quote,
  Star,
} from 'lucide-react';
import {
  TESTIMONIAL_AUTOPLAY_MS,
  TESTIMONIAL_RELATION_LABELS,
  TESTIMONIALS_SECTION_COPY,
} from '@/constants/credentials';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { getInitials } from '@/lib/credentials';
import {
  getNextGalleryIndexFromSwipe,
  isSafeHttpUrl,
  wrapGalleryIndex,
} from '@/lib/journey-beyond';
import { cn } from '@/lib/utils';
import { ScrollReveal } from '@/components/motion';
import { SectionHeader } from '@/components/ui';
import type { TestimonialItemData } from '@/types/credentials';

interface TestimonialsSectionProps {
  items: TestimonialItemData[];
}

/**
 * Auto-playing Testimonials quote carousel with cross-fade transitions, pause on hover/focus,
 * swipe support on touch devices, pagination dots, and verified LinkedIn links.
 */
export function TestimonialsSection({ items }: TestimonialsSectionProps) {
  const reduced = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [avatarFallback, setAvatarFallback] = useState<{
    url: string;
    stage: 'transformed' | 'direct' | 'initials';
  }>({ url: '', stage: 'transformed' });

  const total = items.length;
  const safeIndex = Math.min(activeIndex, Math.max(0, total - 1));
  const current = items[safeIndex];

  useEffect(() => {
    if (reduced || paused || total <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => wrapGalleryIndex(prev, 1, total));
    }, TESTIMONIAL_AUTOPLAY_MS);

    return () => window.clearInterval(timer);
  }, [reduced, paused, total]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const next = getNextGalleryIndexFromSwipe(safeIndex, total, info.offset.x, info.velocity.x);
    if (next !== safeIndex) setActiveIndex(next);
  };

  if (!current) return null;

  const rawAvatar = current.avatar ?? '';
  const avatarStage = avatarFallback.url === rawAvatar ? avatarFallback.stage : 'transformed';
  const avatarSrc =
    !rawAvatar || avatarStage === 'initials'
      ? ''
      : avatarStage === 'transformed' && isCloudinaryUrl(rawAvatar)
        ? buildCloudinaryImageUrl(rawAvatar, {
            width: 112,
            quality: 'auto',
            crop: 'fill',
            gravity: 'face',
          })
        : rawAvatar;
  const hasLinkedin = isSafeHttpUrl(current.linkedinUrl);

  return (
    <section
      id="testimonials"
      aria-label="Testimonials"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <SectionHeader
            align="center"
            eyebrow={TESTIMONIALS_SECTION_COPY.eyebrow}
            title={TESTIMONIALS_SECTION_COPY.title}
            subtitle={TESTIMONIALS_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          className="mx-auto max-w-3xl space-y-6"
        >
          <div className="surface-glass relative overflow-hidden rounded-[var(--radius-xl)] p-7 sm:p-10">
            <Quote
              aria-hidden="true"
              className="pointer-events-none absolute top-6 right-7 h-10 w-10 text-[var(--accent-solid)]/18"
            />

            <AnimatePresence mode="wait">
              <motion.figure
                key={current.id}
                drag={total > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={handleDragEnd}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: reduced ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                className={cn('space-y-6', total > 1 && 'cursor-grab active:cursor-grabbing')}
              >
                <div
                  className="flex items-center gap-1 text-amber-400"
                  aria-label={`Rated ${current.rating} out of 5`}
                >
                  {Array.from({ length: 5 }).map((_, starIdx) => (
                    <Star
                      key={starIdx}
                      className={cn(
                        'h-4 w-4',
                        starIdx < current.rating ? 'fill-current' : 'text-[var(--border-strong)]',
                      )}
                      aria-hidden="true"
                    />
                  ))}
                  <span className="ml-2 text-xs text-[var(--text-muted)]">
                    {TESTIMONIAL_RELATION_LABELS[current.relation]}
                  </span>
                </div>

                <blockquote className="text-base leading-relaxed text-[var(--text-primary)] sm:text-lg">
                  &ldquo;{current.quote}&rdquo;
                </blockquote>

                <figcaption className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-5">
                  <div className="flex items-center gap-3.5">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-accent)] bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent-solid)]">
                      {avatarSrc ? (
                        <Image
                          key={`${avatarSrc}-${avatarStage}`}
                          src={avatarSrc}
                          alt={current.name}
                          fill
                          sizes="48px"
                          unoptimized={avatarSrc.startsWith('http')}
                          referrerPolicy="no-referrer"
                          className="object-cover"
                          onError={() =>
                            setAvatarFallback({
                              url: rawAvatar,
                              stage:
                                avatarStage === 'transformed' && isCloudinaryUrl(rawAvatar)
                                  ? 'direct'
                                  : 'initials',
                            })
                          }
                        />
                      ) : (
                        <span>{getInitials(current.name)}</span>
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {current.name}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {current.role} · {current.company}
                      </p>
                    </div>
                  </div>

                  {hasLinkedin && (
                    <a
                      href={current.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[var(--accent-solid)] hover:underline underline-offset-4"
                    >
                      <span>LinkedIn</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </figcaption>
              </motion.figure>
            </AnimatePresence>
          </div>

          {total > 1 && (
            <div className="flex items-center justify-between gap-4">
              <div
                role="tablist"
                aria-label="Testimonial slides"
                className="flex items-center gap-2"
              >
                {items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === safeIndex}
                    aria-label={`View testimonial ${idx + 1} from ${item.name}`}
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      'h-2.5 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]',
                      idx === safeIndex
                        ? 'w-8 bg-accent-gradient'
                        : 'w-2.5 bg-[var(--border-strong)] hover:bg-[var(--text-muted)]',
                    )}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => wrapGalleryIndex(prev, -1, total))}
                  aria-label="Previous testimonial"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => wrapGalleryIndex(prev, 1, total))}
                  aria-label="Next testimonial"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)]/45 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
