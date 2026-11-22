import { getPublicSiteUrl } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { getRedis } from '@/lib/redis';
import { calculateSeoScore } from '@/lib/system/helpers';
import {
  ArticleModel,
  DEFAULT_SEO_JSON_LD,
  DEFAULT_SEO_PAGES,
  DEFAULT_SEO_ROBOTS,
  ProjectModel,
} from '@/models';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { systemRepository } from '@/repositories/system.repository';
import type { SeoOverviewDto, UpdateSeoConfigInput } from '@/types/system';

interface AuditActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

function buildRobotsTextPreview(
  siteUrl: string,
  robots: UpdateSeoConfigInput['robots'],
): string {
  if (!robots.allowIndexing) {
    return `User-agent: *\nDisallow: /\n\nSitemap: ${siteUrl}/sitemap.xml`;
  }
  const disallow = Array.from(new Set(['/admin', '/api/admin', ...robots.disallowPaths]));
  const lines = [
    'User-agent: *',
    'Allow: /',
    ...disallow.map((p) => `Disallow: ${p}`),
    ...(robots.customRules.trim() ? ['', robots.customRules.trim()] : []),
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
  ];
  return lines.join('\n');
}

export const seoService = {
  async getOverview(): Promise<SeoOverviewDto> {
    const siteUrl = getPublicSiteUrl();
    const settings = await systemRepository.getSettings();

    const config: UpdateSeoConfigInput = {
      global: {
        title: settings.seo.title,
        description: settings.seo.description,
        keywords: settings.seo.keywords ?? [],
        ogImage: settings.seo.ogImage ?? '/opengraph-image',
        canonicalBase: settings.seo.canonicalBase || siteUrl,
        twitterCard: settings.seo.twitterCard ?? 'summary_large_image',
        twitterHandle: settings.seo.twitterHandle ?? '',
        jobTitle: settings.seo.jobTitle ?? 'Senior AI / Full Stack Engineer',
      },
      pages:
        settings.seoPages && settings.seoPages.length > 0
          ? settings.seoPages
          : DEFAULT_SEO_PAGES.map((p) => ({ ...p })),
      jsonLd: {
        ...DEFAULT_SEO_JSON_LD,
        ...(settings.seoJsonLd ?? {}),
        url: settings.seoJsonLd?.url || siteUrl,
      },
      robots: {
        ...DEFAULT_SEO_ROBOTS,
        ...(settings.seoRobots ?? {}),
      },
    };

    const { score, hints } = calculateSeoScore(config);
    const nowIso = new Date().toISOString();
    const sitemapUrls: SeoOverviewDto['sitemapUrls'] = [
      { url: siteUrl, source: 'Static (Home)', lastModified: nowIso, priority: 1.0 },
      { url: `${siteUrl}/projects`, source: 'Static (Projects)', lastModified: nowIso, priority: 0.9 },
      { url: `${siteUrl}/articles`, source: 'Static (Articles)', lastModified: nowIso, priority: 0.85 },
      { url: `${siteUrl}/contact`, source: 'Static (Contact)', lastModified: nowIso, priority: 0.7 },
    ];

    if (isDatabaseConfigured()) {
      try {
        await connectDB();
        const [projects, articles] = await Promise.all([
          ProjectModel.find({ status: 'published', visible: true })
            .select('slug title updatedAt')
            .lean<Array<{ slug: string; title?: string; updatedAt?: Date }>>(),
          ArticleModel.find({ status: 'published', visible: true })
            .select('slug title updatedAt')
            .lean<Array<{ slug: string; title?: string; updatedAt?: Date }>>(),
        ]);

        for (const p of projects) {
          if (!p.slug) continue;
          sitemapUrls.push({
            url: `${siteUrl}/projects/${encodeURIComponent(p.slug)}`,
            source: `Project: ${p.title ?? p.slug}`,
            lastModified: p.updatedAt ? p.updatedAt.toISOString() : nowIso,
            priority: 0.8,
          });
        }
        for (const a of articles) {
          if (!a.slug) continue;
          sitemapUrls.push({
            url: `${siteUrl}/articles/${encodeURIComponent(a.slug)}`,
            source: `Article: ${a.title ?? a.slug}`,
            lastModified: a.updatedAt ? a.updatedAt.toISOString() : nowIso,
            priority: 0.75,
          });
        }
      } catch {
        // Static entries already populated
      }
    }

    return {
      config,
      score,
      hints,
      sitemapUrls,
      robotsPreview: buildRobotsTextPreview(siteUrl, config.robots),
      siteUrl,
    };
  },

  async updateConfig(input: UpdateSeoConfigInput, actor: AuditActor): Promise<SeoOverviewDto> {
    const beforeSettings = await systemRepository.getSettings();

    await systemRepository.updateSettings({
      seo: {
        title: input.global.title,
        description: input.global.description,
        keywords: input.global.keywords,
        ogImage: input.global.ogImage,
        canonicalBase: input.global.canonicalBase,
        twitterCard: input.global.twitterCard,
        twitterHandle: input.global.twitterHandle,
        jobTitle: input.global.jobTitle,
      },
      seoPages: input.pages,
      seoJsonLd: input.jsonLd,
      seoRobots: input.robots,
    });

    await getRedis()
      .del(CACHE_KEYS.publicSettings(), CACHE_KEYS.settings())
      .catch(() => {});

    await auditLogRepository.record({
      action: 'seo.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'seo_settings',
      entityId: 'global',
      before: {
        title: beforeSettings.seo.title,
        description: beforeSettings.seo.description,
        allowIndexing: beforeSettings.seoRobots?.allowIndexing ?? true,
      },
      after: {
        title: input.global.title,
        description: input.global.description,
        allowIndexing: input.robots.allowIndexing,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Updated global/page SEO metadata, JSON-LD Person, and robots rules',
    });

    return this.getOverview();
  },
};
