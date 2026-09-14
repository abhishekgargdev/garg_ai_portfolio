import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  PORTFOLIO_SECTION_KEYS,
  type PortfolioSectionKey,
} from '@/constants/sections';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { normalizeNavigationConfig } from '@/lib/navigation/filter';
import { DEFAULT_SEO_SETTINGS, DEFAULT_SOCIALS } from '@/models/settings.model';
import { sectionRepository } from '@/repositories/section.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import { articlesService } from '@/services/articles.service';
import { projectsService } from '@/services/projects.service';
import type { PublicSearchIndexDto } from '@/types/navigation';
import type { SectionDocumentBase } from '@/types/section';
import type { PublicSettings } from '@/types/settings';

export interface HomeSectionBundle {
  key: PortfolioSectionKey;
  items: SectionDocumentBase[];
}

export interface HomePageData {
  settings: PublicSettings;
  sections: HomeSectionBundle[];
}

function normalizeSectionOrder(rawOrder?: string[]): PortfolioSectionKey[] {
  const validSet = new Set<string>(PORTFOLIO_SECTION_KEYS);
  const seen = new Set<PortfolioSectionKey>();
  const ordered: PortfolioSectionKey[] = [];

  for (const key of rawOrder ?? []) {
    if (validSet.has(key) && !seen.has(key as PortfolioSectionKey)) {
      const typed = key as PortfolioSectionKey;
      seen.add(typed);
      ordered.push(typed);
    }
  }

  for (const fallbackKey of DEFAULT_SECTION_ORDER) {
    if (!seen.has(fallbackKey)) {
      ordered.push(fallbackKey);
    }
  }

  return ordered;
}

function normalizeSectionVisibility(
  rawVisibility?: Record<string, boolean>,
): Record<PortfolioSectionKey, boolean> {
  const result: Record<PortfolioSectionKey, boolean> = { ...DEFAULT_SECTION_VISIBILITY };
  if (!rawVisibility) return result;
  for (const key of PORTFOLIO_SECTION_KEYS) {
    if (typeof rawVisibility[key] === 'boolean') {
      result[key] = rawVisibility[key];
    }
  }
  return result;
}

/**
 * Pure helper computing the ordered list of sections that are both marked visible
 * and contain at least one published, visible record.
 */
export function resolveOrderedVisibleSections(
  sectionOrder: PortfolioSectionKey[],
  sectionVisibility: Record<PortfolioSectionKey, boolean>,
  itemsBySection: Record<string, SectionDocumentBase[]>,
): HomeSectionBundle[] {
  const ordered = normalizeSectionOrder(sectionOrder);
  const result: HomeSectionBundle[] = [];

  for (const key of ordered) {
    if (!sectionVisibility[key]) continue;
    const items = itemsBySection[key] ?? [];
    if (items.length === 0) continue;
    result.push({ key, items });
  }

  return result;
}

function defaultRawSettings() {
  return {
    siteName: 'Abhishek Garg',
    tagline: 'Senior AI & Full Stack Engineer · MERN, Next.js, TypeScript, Node.js & LLM Systems',
    socials: DEFAULT_SOCIALS,
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
    seo: { ...DEFAULT_SEO_SETTINGS },
    navigation: normalizeNavigationConfig(null),
    publicCalendarEnabled: true,
  };
}

async function fetchRawSettings() {
  if (!isDatabaseConfigured()) {
    return defaultRawSettings();
  }

  try {
    const doc = await settingsRepository.getOrCreate();
    return {
      siteName: doc.siteName || 'Abhishek Garg',
      tagline:
        doc.tagline ||
        'Senior AI & Full Stack Engineer · MERN, Next.js, TypeScript, Node.js & LLM Systems',
      socials: Array.isArray(doc.socials) && doc.socials.length > 0 ? doc.socials : DEFAULT_SOCIALS,
      sectionOrder: normalizeSectionOrder(doc.sectionOrder),
      sectionVisibility: normalizeSectionVisibility(doc.sectionVisibility),
      seo: {
        ...DEFAULT_SEO_SETTINGS,
        ...(doc.seo ?? {}),
      },
      navigation: normalizeNavigationConfig(doc.navigation),
      publicCalendarEnabled: doc.calendar?.publicEnabled !== false,
    };
  } catch (err) {
    logger.warn('Falling back to default public settings because MongoDB query failed', {
      error: err,
    });
    return defaultRawSettings();
  }
}

async function fetchPublishedSectionItemsCached(
  key: PortfolioSectionKey,
): Promise<SectionDocumentBase[]> {
  if (!isDatabaseConfigured()) return [];

  try {
    const res = await getOrSet<SectionDocumentBase[]>(
      CACHE_KEYS.publicSection(key),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      () => sectionRepository.listPublic(key),
      [CACHE_KEYS.publicSectionPrefix(key)],
    );
    return res.value;
  } catch (err) {
    logger.warn('Failed to fetch public section items', { section: key, error: err });
    return [];
  }
}

export const publicPortfolioService = {
  /**
   * Fetches settings and all visible published sections in parallel (Promise.all) via cached helpers.
   * Empty or hidden sections are stripped from both the rendered page and activeSections nav list.
   */
  async getHomePageData(): Promise<HomePageData> {
    const result = await getOrSet<HomePageData>(
      CACHE_KEYS.publicHome(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const rawSettings = await fetchRawSettings();
        const visibleCandidates = rawSettings.sectionOrder.filter(
          (key) => rawSettings.sectionVisibility[key],
        );

        const fetchedEntries = await Promise.all(
          visibleCandidates.map(async (key) => {
            const items = await fetchPublishedSectionItemsCached(key);
            return [key, items] as const;
          }),
        );

        const itemsBySection: Record<string, SectionDocumentBase[]> = {};
        for (const [key, items] of fetchedEntries) {
          itemsBySection[key] = items;
        }

        const sections = resolveOrderedVisibleSections(
          rawSettings.sectionOrder,
          rawSettings.sectionVisibility,
          itemsBySection,
        );

        const activeKeySet = new Set(sections.map((section) => section.key));
        const dedicatedKeys: PortfolioSectionKey[] = [
          'about',
          'journey',
          'beyond-the-code',
          'experience',
          'education',
          'skills',
          'certifications',
          'achievements',
          'testimonials',
          'articles',
          'contact',
        ];
        for (const key of dedicatedKeys) {
          if (rawSettings.sectionVisibility[key]) {
            activeKeySet.add(key);
          }
        }
        const activeSections = rawSettings.sectionOrder.filter((key) => activeKeySet.has(key));

        const settings: PublicSettings = {
          siteName: rawSettings.siteName,
          tagline: rawSettings.tagline,
          socials: rawSettings.socials.filter((social) => social.visible),
          sectionOrder: rawSettings.sectionOrder,
          sectionVisibility: rawSettings.sectionVisibility,
          activeSections,
          seo: rawSettings.seo,
          navigation: rawSettings.navigation,
          publicCalendarEnabled: rawSettings.publicCalendarEnabled,
        };

        return { settings, sections };
      },
      [CACHE_KEYS.publicHome()],
    );

    return result.value;
  },

  /**
   * Cached public settings payload consumed by /api/public/settings, IslandNav, Footer, and generateMetadata.
   */
  async getPublicSettings(): Promise<{ settings: PublicSettings; cached: boolean }> {
    const result = await getOrSet<PublicSettings>(
      CACHE_KEYS.publicSettings(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const { settings } = await this.getHomePageData();
        return settings;
      },
      [CACHE_KEYS.publicSettings()],
    );

    return { settings: result.value, cached: result.cached };
  },

  /**
   * Lightweight public search index (projects + articles) consumed by the lazy-loaded Command Palette.
   */
  async getNavigationSearchIndex(): Promise<{ index: PublicSearchIndexDto; cached: boolean }> {
    const result = await getOrSet<PublicSearchIndexDto>(
      CACHE_KEYS.publicNavigationIndex(),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const [projectsRes, articles] = await Promise.all([
          projectsService.getPublicProjectsForHome(),
          articlesService.getAllPublishedForRss(),
        ]);

        return {
          projects: projectsRes.items.slice(0, 40).map((project) => ({
            id: project.id,
            slug: project.slug,
            title: project.title,
            summary: project.tagline,
            tags: [
              ...project.tags,
              ...project.techStack.slice(0, 6).map((tech) => tech.name),
            ],
          })),
          articles: articles.slice(0, 40).map((article) => ({
            id: article.id,
            slug: article.slug,
            title: article.title,
            summary: article.excerpt,
            tags: [...article.tags, article.category],
          })),
        };
      },
      [
        CACHE_KEYS.publicSectionPrefix('projects'),
        CACHE_KEYS.publicSectionPrefix('articles'),
      ],
    );

    return { index: result.value, cached: result.cached };
  },
};
