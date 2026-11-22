import type { MetadataRoute } from 'next';
import { getPublicSiteUrl } from '@/config/env';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { ArticleModel, ProjectModel } from '@/models';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getPublicSiteUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/projects`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/articles`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/resume`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/activity`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.75,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];

  if (!isDatabaseConfigured()) {
    return entries;
  }

  try {
    await connectDB();
    const [projects, articles] = await Promise.all([
      ProjectModel.find({ status: 'published', visible: true })
        .select('slug updatedAt')
        .lean<Array<{ slug: string; updatedAt?: Date }>>(),
      ArticleModel.find({ status: 'published', visible: true })
        .select('slug updatedAt')
        .lean<Array<{ slug: string; updatedAt?: Date }>>(),
    ]);

    for (const p of projects) {
      if (!p.slug) continue;
      entries.push({
        url: `${baseUrl}/projects/${encodeURIComponent(p.slug)}`,
        lastModified: p.updatedAt ?? now,
        changeFrequency: 'monthly',
        priority: 0.8,
      });
    }

    for (const a of articles) {
      if (!a.slug) continue;
      entries.push({
        url: `${baseUrl}/articles/${encodeURIComponent(a.slug)}`,
        lastModified: a.updatedAt ?? now,
        changeFrequency: 'monthly',
        priority: 0.75,
      });
    }
  } catch {
    // Gracefully return static entries when DB is transiently unavailable
  }

  return entries;
}
