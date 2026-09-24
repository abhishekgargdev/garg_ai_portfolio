export const PROJECT_TYPES = ['live', 'personal'] as const;
export type ProjectTypeValue = (typeof PROJECT_TYPES)[number];

export const PROJECT_TYPE_LABELS: Record<ProjectTypeValue, string> = {
  live: 'Live Project',
  personal: 'Personal Project',
};

export const PROJECT_TAB_LABELS: Record<'all' | ProjectTypeValue, string> = {
  all: 'All Projects',
  live: 'Live Projects',
  personal: 'Personal Projects',
};

export const PROJECT_SORT_OPTIONS = ['featured', 'newest'] as const;
export type ProjectSortValue = (typeof PROJECT_SORT_OPTIONS)[number];

export const PROJECT_GALLERY_MEDIA_TYPES = ['image', 'video'] as const;
export const PROJECT_DEMO_VIDEO_TYPES = ['youtube', 'cloudinary'] as const;

export const PROJECTS_HOME_FEATURED_LIMIT = 6;
export const PROJECTS_DEFAULT_PAGE_SIZE = 9;
export const PROJECTS_MAX_PAGE_SIZE = 50;
export const PROJECTS_CARD_MAX_TECH_CHIPS = 4;

/**
 * Pre-seeded FAQ question templates exposed in admin forms and sample JSON
 * so every project deep-dive answers the questions hiring managers ask most.
 */
export const PROJECT_FAQ_TEMPLATES: readonly string[] = [
  'What does it do?',
  'Why was it built?',
  'What was my exact role?',
  'What was the hardest problem?',
  'How is it deployed?',
  'What would I improve?',
  'How does it scale?',
  'What security measures exist?',
] as const;

export interface ProjectTocItem {
  id: string;
  label: string;
}

export const PROJECT_DETAIL_TOC_DEFINITIONS: readonly ProjectTocItem[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'key-features', label: 'What it does' },
  { id: 'problem-statement', label: 'Problem statement' },
  { id: 'role-responsibilities', label: 'Role & responsibilities' },
  { id: 'contributions', label: 'Key contributions' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'tech-stack', label: 'Tech stack' },
  { id: 'challenges', label: 'Challenges & solutions' },
  { id: 'results', label: 'Results & metrics' },
  { id: 'demo-video', label: 'Demo video' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'learnings', label: 'Learnings' },
  { id: 'future-improvements', label: 'Future improvements' },
  { id: 'testimonials', label: 'Endorsements' },
  { id: 'faqs', label: 'FAQ' },
] as const;
