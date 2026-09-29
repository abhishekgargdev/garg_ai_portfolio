export const ARTICLE_CATEGORIES = [
  'AI & LLM Engineering',
  'Full Stack Architecture',
  'Databases & Performance',
  'System Design',
  'Career & Engineering',
] as const;

export type ArticleCategoryValue = (typeof ARTICLE_CATEGORIES)[number];

export const ARTICLES_HOME_PREVIEW_LIMIT = 3;
export const ARTICLES_DEFAULT_PAGE_SIZE = 6;
export const ARTICLES_MAX_PAGE_SIZE = 30;
export const ARTICLE_WORDS_PER_MINUTE = 200;

export interface ArticleTocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}
