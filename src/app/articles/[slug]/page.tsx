import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicSiteUrl } from '@/config/env';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { buildArticleJsonLd } from '@/lib/articles';
import { AppError } from '@/lib/errors';
import { buildPageMetadata, serializeJsonLd } from '@/lib/seo';
import { articlesService } from '@/services/articles.service';
import { ArticleDetailView } from '@/components/public/articles';

export const revalidate = 60;

interface ArticlePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const slugs = await articlesService.listPublishedSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { payload } = await articlesService.getPublicArticleBySlug(slug);
    const { article } = payload;
    return buildPageMetadata({
      title: article.seo.title || article.title,
      description: article.seo.description || article.excerpt,
      path: PUBLIC_ROUTES.ARTICLE_DETAIL(article.slug),
      image: article.seo.ogImage || article.coverImage || undefined,
      keywords: [article.category, ...article.tags],
    });
  } catch {
    return buildPageMetadata({
      title: 'Article Not Found',
      path: PUBLIC_ROUTES.ARTICLES,
      noIndex: true,
    });
  }
}

export default async function ArticleDetailPage({ params }: ArticlePageProps) {
  const { slug } = await params;

  let payload;
  try {
    const res = await articlesService.getPublicArticleBySlug(slug);
    payload = res.payload;
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 404) {
      notFound();
    }
    throw err;
  }

  const siteUrl = getPublicSiteUrl();
  const canonicalUrl = `${siteUrl}${PUBLIC_ROUTES.ARTICLE_DETAIL(payload.article.slug)}`;
  const articleJsonLd = serializeJsonLd(buildArticleJsonLd(payload.article, siteUrl));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: articleJsonLd }}
      />
      <ArticleDetailView payload={payload} canonicalUrl={canonicalUrl} />
    </>
  );
}
