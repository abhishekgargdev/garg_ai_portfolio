'use client';

import Image from 'next/image';
import { useState } from 'react';
import Markdown from 'react-markdown';
import {
  Code2,
  Cpu,
  Database,
  Globe,
  Languages,
  Layers,
  MapPin,
  Server,
  ShieldCheck,
  Sparkles,
  Workflow,
  Zap,
} from 'lucide-react';
import type { AboutStrengthIconKey } from '@/constants/about';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { sanitizeUrl } from '@/lib/utils';
import { CountUp, ScrollReveal, TiltCard } from '@/components/motion';
import { Card, SectionHeader } from '@/components/ui';
import { FocusCarousel } from '@/components/public/about/focus-carousel';
import type { AboutData } from '@/types/about';

interface AboutSectionProps {
  about: AboutData;
}

function renderStrengthIcon(icon: AboutStrengthIconKey) {
  const cls = 'h-5 w-5 text-[var(--accent-solid)]';
  switch (icon) {
    case 'cpu':
      return <Cpu className={cls} aria-hidden="true" />;
    case 'layers':
      return <Layers className={cls} aria-hidden="true" />;
    case 'server':
      return <Server className={cls} aria-hidden="true" />;
    case 'database':
      return <Database className={cls} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'zap':
      return <Zap className={cls} aria-hidden="true" />;
    case 'workflow':
      return <Workflow className={cls} aria-hidden="true" />;
    case 'globe':
      return <Globe className={cls} aria-hidden="true" />;
    default:
      return <Code2 className={cls} aria-hidden="true" />;
  }
}

/**
 * Public About section:
 * - Two-column desktop layout (stacked on mobile)
 * - Left: Markdown narrative with larger lead paragraph, location/languages, optional photo & fun facts
 * - Right: 2-col CountUp highlight stats, 2x2 TiltCard strengths grid, and rotating FocusCarousel
 */
export function AboutSection({ about }: AboutSectionProps) {
  const safeSecondImage = about.image ? sanitizeUrl(about.image.url) : '';
  const [imageFallbackState, setImageFallbackState] = useState<{
    url: string;
    mode: 'transformed' | 'direct' | 'hidden';
  }>({ url: safeSecondImage, mode: 'transformed' });

  const imageFallbackMode =
    imageFallbackState.url === safeSecondImage ? imageFallbackState.mode : 'transformed';
  const resolvedSecondImage = !safeSecondImage
    ? ''
    : imageFallbackMode === 'transformed' && isCloudinaryUrl(safeSecondImage)
      ? buildCloudinaryImageUrl(safeSecondImage, { width: 1200, quality: 'auto', format: 'auto' })
      : safeSecondImage;

  const displayLocation = about.location.replace(/\s*\(TODO-VERIFY:[^)]*\)/gi, '').trim();
  const visibleFunFacts = about.funFacts.filter((fact) => !fact.startsWith('TODO-VERIFY'));

  return (
    <section
      id="about"
      aria-labelledby="heading-about"
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <div id="heading-about">
            <SectionHeader
              eyebrow="Introduction"
              title="About Me"
              subtitle="Engineering perspective, production highlights, and core technical strengths."
            />
          </div>
        </ScrollReveal>

        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left column: Rich Markdown summary (first paragraph larger) + metadata */}
          <ScrollReveal className="space-y-6 lg:col-span-6">
            <div className="space-y-4 text-[var(--text-secondary)] leading-relaxed [&>p:first-of-type]:text-lg [&>p:first-of-type]:sm:text-xl [&>p:first-of-type]:font-medium [&>p:first-of-type]:text-[var(--text-primary)] [&>p:first-of-type]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-[var(--text-primary)]">
              <Markdown>{about.summary}</Markdown>
            </div>

            {/* Location & Languages */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {displayLocation && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <MapPin className="h-3.5 w-3.5 text-[var(--accent-solid)]" aria-hidden="true" />
                  <span>{displayLocation}</span>
                </div>
              )}

              {about.languages.length > 0 && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  <Languages
                    className="h-3.5 w-3.5 text-[var(--accent-solid)]"
                    aria-hidden="true"
                  />
                  <span>{about.languages.join(' · ')}</span>
                </div>
              )}
            </div>

            {/* Optional second editorial photo */}
            {resolvedSecondImage && about.image && imageFallbackMode !== 'hidden' && (
              <div className="relative h-56 w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <Image
                  key={`${resolvedSecondImage}-${imageFallbackMode}`}
                  src={resolvedSecondImage}
                  alt={about.image.alt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  unoptimized={resolvedSecondImage.startsWith('http')}
                  referrerPolicy="no-referrer"
                  className="object-cover"
                  onError={() =>
                    setImageFallbackState({
                      url: safeSecondImage,
                      mode:
                        imageFallbackMode === 'transformed' && isCloudinaryUrl(safeSecondImage)
                          ? 'direct'
                          : 'hidden',
                    })
                  }
                />
              </div>
            )}

            {/* Fun facts */}
            {visibleFunFacts.length > 0 && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-glass)] p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  Quick Notes
                </p>
                <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
                  {visibleFunFacts.map((fact) => (
                    <li key={fact} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-solid)]"
                      />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ScrollReveal>

          {/* Right column: Stat cards (2 cols) + 2x2 TiltCard strengths + rotating focus carousel */}
          <ScrollReveal delay={0.08} className="space-y-6 lg:col-span-6">
            {/* Highlights stats — 2 columns on mobile & desktop */}
            <div className="grid grid-cols-2 gap-4">
              {about.highlights.map((stat) => (
                <Card
                  key={stat.label}
                  variant="glass"
                  interactive
                  className="p-4 sm:p-5 space-y-1"
                >
                  <p className="text-2xl sm:text-3xl font-bold tracking-tight text-accent-gradient">
                    <CountUp to={stat.value} suffix={stat.suffix} />
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-[var(--text-secondary)]">
                    {stat.label}
                  </p>
                </Card>
              ))}
            </div>

            {/* Strengths 2x2 grid of TiltCards */}
            <div className="grid gap-4 sm:grid-cols-2">
              {about.strengths.slice(0, 4).map((strength) => (
                <TiltCard key={strength.title} maxTilt={6} className="h-full">
                  <Card
                    variant="glass"
                    className="h-full p-5 space-y-3 hover:border-[var(--border-accent)] hover:shadow-[var(--shadow-glow)] transition-all"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-accent)] bg-[var(--accent-soft)]">
                      {renderStrengthIcon(strength.icon)}
                    </div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {strength.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {strength.description}
                    </p>
                  </Card>
                </TiltCard>
              ))}
            </div>

            {/* Rotating "Currently focused on" chip carousel */}
            <FocusCarousel items={about.currentFocus} />
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
