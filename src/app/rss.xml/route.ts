import { getPublicSiteUrl } from '@/config/env';
import { buildRssXml } from '@/lib/articles';
import { articlesService } from '@/services/articles.service';

export const revalidate = 300;

export async function GET() {
  const articles = await articlesService.getAllPublishedForRss();
  const xml = buildRssXml(articles, getPublicSiteUrl());

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
