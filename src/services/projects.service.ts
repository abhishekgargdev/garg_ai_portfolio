import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  findAdjacentProjects,
  findRelatedProjects,
  queryProjects,
  sortProjects,
} from '@/lib/projects';
import { projectSchema } from '@/lib/validators/projects';
import { DEFAULT_PROJECTS } from '@/models/project.model';
import { projectsRepository } from '@/repositories/projects.repository';
import type {
  PaginatedProjectsResult,
  ProjectData,
  ProjectDetailPayload,
  ProjectsListQuery,
} from '@/types/projects';

async function loadAllPublishedProjects(): Promise<ProjectData[]> {
  if (!isDatabaseConfigured()) {
    return sortProjects(DEFAULT_PROJECTS, 'featured');
  }

  try {
    const docs = await projectsRepository.listPublished();
    if (docs.length === 0) {
      return sortProjects(DEFAULT_PROJECTS, 'featured');
    }

    const validated = docs.reduce<ProjectData[]>((acc, item) => {
      const parsed = projectSchema.safeParse(item);
      if (parsed.success) acc.push(parsed.data);
      return acc;
    }, []);

    return sortProjects(validated, 'featured');
  } catch (err) {
    logger.warn('Falling back to sample Projects data because MongoDB query failed', {
      error: err,
    });
    return sortProjects(DEFAULT_PROJECTS, 'featured');
  }
}

export const projectsService = {
  /**
   * Returns paginated, filtered public projects plus directory facets, cached via Upstash Redis.
   */
  async getPublicProjects(
    query: Partial<ProjectsListQuery> = {},
  ): Promise<{ result: PaginatedProjectsResult; cached: boolean }> {
    const normalizedKey = CACHE_KEYS.publicProjects(
      query.type,
      query.tag,
      query.tech,
      query.q,
      query.sort,
      query.featured,
      query.page,
      query.limit,
    );

    const cachedResult = await getOrSet<PaginatedProjectsResult>(
      normalizedKey,
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const allProjects = await loadAllPublishedProjects();
        return queryProjects(allProjects, query);
      },
      [CACHE_KEYS.publicSectionPrefix('projects')],
    );

    return { result: cachedResult.value, cached: cachedResult.cached };
  },

  /**
   * Returns all published projects for the Home preview tabs (Live / Personal).
   */
  async getPublicProjectsForHome(): Promise<{ items: ProjectData[]; cached: boolean }> {
    const cachedResult = await getOrSet<ProjectData[]>(
      CACHE_KEYS.publicProjects('all', undefined, undefined, undefined, 'featured', undefined, 1, 50),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      loadAllPublishedProjects,
      [CACHE_KEYS.publicSectionPrefix('projects')],
    );

    return { items: cachedResult.value, cached: cachedResult.cached };
  },

  /**
   * Returns a single project detail payload including related projects, previous/next links,
   * and recorded view count. Throws AppError(NOT_FOUND, 404) if slug does not exist.
   */
  async getPublicProjectBySlug(
    slug: string,
  ): Promise<{ payload: ProjectDetailPayload; cached: boolean }> {
    const normalizedSlug = slug.trim().toLowerCase();

    const cachedResult = await getOrSet<ProjectDetailPayload | null>(
      CACHE_KEYS.publicProjectDetail(normalizedSlug),
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      async () => {
        const allProjects = await loadAllPublishedProjects();
        const project = allProjects.find((p) => p.slug === normalizedSlug) ?? null;
        if (!project) return null;

        let viewCount = 0;
        if (isDatabaseConfigured()) {
          try {
            viewCount = await projectsRepository.countProjectViews(normalizedSlug);
          } catch (err) {
            logger.warn('Failed to count project page views', { slug: normalizedSlug, error: err });
          }
        }

        const relatedProjects = findRelatedProjects(project, allProjects, 3);
        const { previousProject, nextProject } = findAdjacentProjects(normalizedSlug, allProjects);

        return {
          project,
          relatedProjects,
          previousProject,
          nextProject,
          viewCount,
        };
      },
      [
        CACHE_KEYS.publicSectionPrefix('projects'),
        CACHE_KEYS.publicProjectDetail(normalizedSlug),
      ],
    );

    if (!cachedResult.value) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        `Project "${normalizedSlug}" was not found.`,
        404,
      );
    }

    return { payload: cachedResult.value, cached: cachedResult.cached };
  },

  /**
   * Lists all published project slugs for Next.js `generateStaticParams`.
   */
  async listPublishedSlugs(): Promise<string[]> {
    const allProjects = await loadAllPublishedProjects();
    return allProjects.map((project) => project.slug);
  },
};
