'use client';

import Image from 'next/image';
import { useState } from 'react';
import { BookOpen, Calendar, GraduationCap } from 'lucide-react';
import { EDUCATION_SECTION_COPY } from '@/constants/credentials';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { formatDateRange } from '@/lib/credentials';
import { ScrollReveal, Stagger, StaggerItem } from '@/components/motion';
import { SectionHeader } from '@/components/ui';
import type { EducationItemData } from '@/types/credentials';

interface EducationSectionProps {
  items: EducationItemData[];
}

/**
 * Education timeline cards with hover glow, grade badge, and coursework highlights.
 */
export function EducationSection({ items }: EducationSectionProps) {
  const [failedLogos, setFailedLogos] = useState<Record<string, true>>({});
  return (
    <section
      id="education"
      aria-label="Education"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <SectionHeader
            eyebrow={EDUCATION_SECTION_COPY.eyebrow}
            title={EDUCATION_SECTION_COPY.title}
            subtitle={EDUCATION_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        <div className="relative pl-7 sm:pl-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3 bottom-3 left-2.5 w-px bg-gradient-to-b from-teal-400/70 via-sky-500/40 to-transparent"
          />

          <Stagger className="space-y-6">
            {items.map((item) => {
              const logoSrc = item.logo
                ? isCloudinaryUrl(item.logo)
                  ? buildCloudinaryImageUrl(item.logo, { width: 96, quality: 'auto' })
                  : item.logo
                : '';

              return (
                <StaggerItem key={item.id}>
                  <article className="group relative surface-glass rounded-[var(--radius-xl)] p-6 transition-all duration-200 hover:border-[var(--accent-solid)]/45 hover:shadow-[var(--shadow-glow)]">
                    <span
                      aria-hidden="true"
                      className="absolute top-7 -left-[25px] sm:-left-[33px] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent-solid)] shadow-[0_0_10px_rgba(20,184,166,0.6)]"
                    />

                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-3.5">
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-solid)]">
                          {logoSrc && !failedLogos[item.id] ? (
                            <Image
                              src={logoSrc}
                              alt={`${item.institution} logo`}
                              fill
                              sizes="44px"
                              unoptimized={logoSrc.startsWith('http')}
                              referrerPolicy="no-referrer"
                              className="object-contain p-1.5"
                              onError={() =>
                                setFailedLogos((prev) => ({ ...prev, [item.id]: true }))
                              }
                            />
                          ) : (
                            <GraduationCap className="h-5 w-5" aria-hidden="true" />
                          )}
                        </div>
                        <div>
                          <h3 className="text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                            {item.degree} — {item.field}
                          </h3>
                          <p className="mt-0.5 text-sm font-medium text-[var(--text-secondary)]">
                            {item.institution}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                            <Calendar className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
                            <span>{formatDateRange(item.start, item.end)}</span>
                          </p>
                        </div>
                      </div>

                      {item.grade && (
                        <span className="inline-flex shrink-0 items-center self-start rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-solid)] tabular-nums">
                          {item.grade}
                        </span>
                      )}
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>

                    {item.coursework.length > 0 && (
                      <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                          <BookOpen className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
                          <span>Key Coursework</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {item.coursework.map((course) => (
                            <span
                              key={`${item.id}-${course}`}
                              className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                            >
                              {course}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </div>
    </section>
  );
}
