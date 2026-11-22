import type { MetadataRoute } from 'next';
import { getPublicSiteUrl } from '@/config/env';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { DEFAULT_SEO_ROBOTS, SettingsModel } from '@/models/settings.model';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = getPublicSiteUrl();
  let config = DEFAULT_SEO_ROBOTS;

  if (isDatabaseConfigured()) {
    try {
      await connectDB();
      const settings = await SettingsModel.findOne({ singletonKey: 'global' })
        .select('seoRobots')
        .lean<{ seoRobots?: typeof DEFAULT_SEO_ROBOTS }>();
      if (settings?.seoRobots) {
        config = settings.seoRobots;
      }
    } catch {
      // Fallback to default robots rules
    }
  }

  if (!config.allowIndexing) {
    return {
      rules: [{ userAgent: '*', disallow: '/' }],
      sitemap: `${baseUrl}/sitemap.xml`,
    };
  }

  const disallow = Array.from(
    new Set(['/admin', '/api', '/preview', '/login', ...(config.disallowPaths ?? [])]),
  );

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
