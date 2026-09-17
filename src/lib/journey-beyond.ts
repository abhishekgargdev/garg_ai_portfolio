import {
  BEYOND_CATEGORIES,
  GALLERY_SWIPE_THRESHOLD_PX,
  GALLERY_SWIPE_VELOCITY_THRESHOLD,
  type BeyondCategory,
  type BeyondFilterValue,
} from '@/constants/beyond';
import type { BeyondItemData } from '@/types/beyond';
import type { JourneyItemData } from '@/types/journey';

/**
 * Sorts journey milestones deterministically by explicit `order` ascending,
 * preserving relative input order on ties.
 */
export function sortJourneyItems(items: readonly JourneyItemData[]): JourneyItemData[] {
  return [...items].sort((a, b) => a.order - b.order);
}

/**
 * Filters Beyond the Code items by category ('all' returns every item) and
 * prioritizes `featured` items before sorting by `order` ascending.
 */
export function filterBeyondItems(
  items: readonly BeyondItemData[],
  category: BeyondFilterValue = 'all',
): BeyondItemData[] {
  const filtered =
    category === 'all' ? [...items] : items.filter((item) => item.category === category);

  return filtered.sort((a, b) => {
    if (a.featured !== b.featured) {
      return a.featured ? -1 : 1;
    }
    return a.order - b.order;
  });
}

/**
 * Computes item counts per Beyond category in canonical order, returning only
 * categories that have at least one item so filter bars stay uncluttered.
 */
export function getBeyondCategoryCounts(
  items: readonly BeyondItemData[],
): Array<{ category: BeyondCategory; count: number }> {
  const counts = new Map<BeyondCategory, number>();
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }

  return BEYOND_CATEGORIES.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
    category: cat,
    count: counts.get(cat) ?? 0,
  }));
}

/**
 * Wraps a gallery index circularly across `[0, total - 1]`.
 */
export function wrapGalleryIndex(current: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  return ((current + delta) % total + total) % total;
}

/**
 * Determines the next gallery index from a horizontal swipe gesture based on
 * drag offset and velocity thresholds. Returns `current` if the gesture was too small.
 */
export function getNextGalleryIndexFromSwipe(
  current: number,
  total: number,
  offsetX: number,
  velocityX: number,
): number {
  if (total <= 1) return current;
  const swipedLeft =
    offsetX < -GALLERY_SWIPE_THRESHOLD_PX || velocityX < -GALLERY_SWIPE_VELOCITY_THRESHOLD;
  const swipedRight =
    offsetX > GALLERY_SWIPE_THRESHOLD_PX || velocityX > GALLERY_SWIPE_VELOCITY_THRESHOLD;

  if (swipedLeft) return wrapGalleryIndex(current, 1, total);
  if (swipedRight) return wrapGalleryIndex(current, -1, total);
  return current;
}

/**
 * Validates that an external link uses an explicit `http:` or `https:` protocol,
 * preventing `javascript:` or `data:` URI injection in rendered anchors.
 */
export function isSafeHttpUrl(url: string | undefined | null): boolean {
  if (!url || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
