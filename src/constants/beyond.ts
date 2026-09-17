export const BEYOND_CATEGORIES = [
  'hobby',
  'sport',
  'travel',
  'book',
  'music',
  'volunteering',
  'other',
] as const;

export type BeyondCategory = (typeof BEYOND_CATEGORIES)[number];

export type BeyondFilterValue = 'all' | BeyondCategory;

export interface BeyondCategoryMeta {
  label: string;
  accentClass: string;
}

export const BEYOND_CATEGORY_META: Record<BeyondCategory, BeyondCategoryMeta> = {
  hobby: {
    label: 'Hobbies',
    accentClass: 'text-teal-400',
  },
  sport: {
    label: 'Sports',
    accentClass: 'text-emerald-400',
  },
  travel: {
    label: 'Travel',
    accentClass: 'text-sky-400',
  },
  book: {
    label: 'Books',
    accentClass: 'text-amber-400',
  },
  music: {
    label: 'Music',
    accentClass: 'text-cyan-400',
  },
  volunteering: {
    label: 'Volunteering',
    accentClass: 'text-indigo-400',
  },
  other: {
    label: 'Other',
    accentClass: 'text-slate-300',
  },
};

export const BEYOND_SECTION_COPY = {
  eyebrow: 'Beyond the Code',
  title: 'Life Outside the Terminal',
  subtitle:
    'Trails, courts, books, acoustic sessions, and community moments that recharge how I think and build.',
} as const;

/**
 * Tiny dark-navy-to-teal SVG shimmer data URI used as a crisp blur placeholder
 * while masonry and lightbox images lazy-load.
 */
export const IMAGE_BLUR_DATA_URL =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiBmaWxsPSIjMEQxNTI4Ii8+PGNpcmNsZSBjeD0iMTYiIGN5PSIxNiIgcj0iMTIiIGZpbGw9IiMxNEI4QTYiIGZpbGwtb3BhY2l0eT0iMC4xMiIvPjwvc3ZnPg==';

export const GALLERY_SWIPE_THRESHOLD_PX = 50;
export const GALLERY_SWIPE_VELOCITY_THRESHOLD = 350;
