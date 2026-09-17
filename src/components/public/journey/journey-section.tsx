'use client';

import { useState } from 'react';
import { JOURNEY_SECTION_COPY } from '@/constants/journey';
import { ScrollReveal } from '@/components/motion';
import { SectionHeader } from '@/components/ui';
import { JourneyLightbox } from '@/components/public/journey/journey-lightbox';
import { JourneyTimeline } from '@/components/public/journey/journey-timeline';
import type { JourneyItemData } from '@/types/journey';

interface JourneySectionProps {
  items: JourneyItemData[];
}

/**
 * Public Journey section wrapping SectionHeader, scroll-linked JourneyTimeline, and Lightbox.
 */
export function JourneySection({ items }: JourneySectionProps) {
  const [lightboxItem, setLightboxItem] = useState<JourneyItemData | null>(null);

  return (
    <section
      id="journey"
      aria-label="Career Journey"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-12">
        <ScrollReveal>
          <SectionHeader
            eyebrow={JOURNEY_SECTION_COPY.eyebrow}
            title={JOURNEY_SECTION_COPY.title}
            subtitle={JOURNEY_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        <JourneyTimeline items={items} onOpenLightbox={setLightboxItem} />
      </div>

      <JourneyLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </section>
  );
}
