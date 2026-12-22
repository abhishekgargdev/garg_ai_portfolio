'use client';

import { ACHIEVEMENTS_SECTION_COPY } from '@/constants/credentials';
import { ScrollReveal } from '@/components/motion';
import {
  CardCarouselControls,
  CardCarouselViewport,
  SectionHeader,
  useCardCarousel,
} from '@/components/ui';
import { AchievementCard } from '@/components/public/achievements/achievement-card';
import type { AchievementItemData } from '@/types/credentials';

interface AchievementsSectionProps {
  items: AchievementItemData[];
}

/**
 * Achievements section:
 * - Large screens (lg+): interactive horizontal scroller with dot pagination,
 *   Prev/Next controls, hover/focus pause, and smooth auto-advance.
 * - Mobile & tablet (< lg): swipeable carousel with prev/next buttons and dot indicators.
 */
export function AchievementsSection({ items }: AchievementsSectionProps) {
  const carousel = useCardCarousel({ itemCount: items.length });

  return (
    <section
      id="achievements"
      aria-label="Key Achievements"
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <ScrollReveal>
            <SectionHeader
              eyebrow={ACHIEVEMENTS_SECTION_COPY.eyebrow}
              title={ACHIEVEMENTS_SECTION_COPY.title}
              subtitle={ACHIEVEMENTS_SECTION_COPY.subtitle}
            />
          </ScrollReveal>

          <CardCarouselControls carousel={carousel} itemLabel="achievements" />
        </div>

        <CardCarouselViewport
          items={items}
          carousel={carousel}
          getKey={(item) => item.id}
          getTitle={(item) => item.title}
          renderCard={(item) => <AchievementCard item={item} />}
          singularLabel="achievement"
          pluralLabel="Achievements"
        />
      </div>
    </section>
  );
}
