'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup } from 'motion/react';
import { Camera } from 'lucide-react';
import {
  BEYOND_SECTION_COPY,
  type BeyondFilterValue,
} from '@/constants/beyond';
import { filterBeyondItems, getBeyondCategoryCounts } from '@/lib/journey-beyond';
import { ScrollReveal } from '@/components/motion';
import { Button, EmptyState, SectionHeader } from '@/components/ui';
import { BeyondCard } from '@/components/public/beyond/beyond-card';
import { BeyondFilterBar } from '@/components/public/beyond/beyond-filter-bar';
import { BeyondGalleryModal } from '@/components/public/beyond/beyond-gallery-modal';
import type { BeyondItemData } from '@/types/beyond';

interface BeyondSectionProps {
  items: BeyondItemData[];
}

/**
 * Public Beyond the Code section featuring animated category filter chips,
 * a responsive masonry grid with Framer Motion layout transitions, and a modal gallery.
 */
export function BeyondSection({ items }: BeyondSectionProps) {
  const [activeCategory, setActiveCategory] = useState<BeyondFilterValue>('all');
  const [selectedItem, setSelectedItem] = useState<BeyondItemData | null>(null);

  const categoryCounts = useMemo(() => getBeyondCategoryCounts(items), [items]);
  const visibleItems = useMemo(
    () => filterBeyondItems(items, activeCategory),
    [items, activeCategory],
  );

  return (
    <section
      id="beyond-the-code"
      aria-label="Beyond the Code"
      className="border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <SectionHeader
            eyebrow={BEYOND_SECTION_COPY.eyebrow}
            title={BEYOND_SECTION_COPY.title}
            subtitle={BEYOND_SECTION_COPY.subtitle}
          />
        </ScrollReveal>

        <LayoutGroup id="beyond-the-code-gallery">
          <BeyondFilterBar
            active={activeCategory}
            totalCount={items.length}
            categoryCounts={categoryCounts}
            onChange={setActiveCategory}
          />

          {visibleItems.length === 0 ? (
            <EmptyState
              icon={<Camera className="h-5 w-5" />}
              title="No moments in this category yet"
              description="Try another category filter or view all entries."
              action={
                <Button variant="secondary" onClick={() => setActiveCategory('all')}>
                  Show all entries
                </Button>
              }
            />
          ) : (
            <div className="columns-1 gap-6 sm:columns-2 lg:columns-3">
              <AnimatePresence mode="popLayout">
                {visibleItems.map((item) => (
                  <BeyondCard
                    key={item.id}
                    item={item}
                    onSelect={setSelectedItem}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </LayoutGroup>
      </div>

      <BeyondGalleryModal item={selectedItem} onClose={() => setSelectedItem(null)} />
    </section>
  );
}
