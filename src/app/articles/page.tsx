import type { Metadata } from 'next';
import { ARTICLES_DEFAULT_PAGE_SIZE } from '@/constants/articles';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { buildPageMetadata } from '@/lib/seo';
import { articlesService } from '@/services/articles.service';
import { ArticlesDirectoryClient } from '@/components/public/articles';

export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: 'Articles & Technical Writing',
  description:
    'In-depth engineering articles and LinkedIn write-ups by Abhishek Garg on AI & LLM systems, Next.js App Router, TypeScript, Node.js, and MongoDB.',
  path: PUBLIC_ROUTES.ARTICLES,
});

export default async function ArticlesPage() {
  const { result } = await articlesService.getPublicArticles({
    page: 1,
    limit: ARTICLES_DEFAULT_PAGE_SIZE,
  });

  return <ArticlesDirectoryClient initialResult={result} />;
}
