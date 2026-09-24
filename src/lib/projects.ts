import {
  PROJECT_DETAIL_TOC_DEFINITIONS,
  type ProjectSortValue,
  type ProjectTocItem,
} from '@/constants/projects';
import { formatMonthYear } from '@/lib/career-clock';
import type {
  PaginatedProjectsResult,
  ProjectData,
  ProjectFaqData,
  ProjectFilterFacets,
  ProjectNavLink,
  ProjectsListQuery,
  ProjectTechItemData,
} from '@/types/projects';

/**
 * Generates a deterministic, URL-safe lowercase slug from any project title.
 */
export function slugifyProjectTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function toTimestamp(dateValue: string | null | undefined): number {
  if (!dateValue) return 0;
  const parsed = Date.parse(dateValue);
  if (!Number.isNaN(parsed)) return parsed;
  const ymMatch = /^(\d{4})-(\d{2})$/.exec(dateValue.trim());
  if (ymMatch) {
    return Date.UTC(Number(ymMatch[1]), Number(ymMatch[2]) - 1, 1);
  }
  return 0;
}

/**
 * Sorts projects by featured priority (`featured` desc, `order` asc, newest startDate)
 * or strictly newest startDate first.
 */
export function sortProjects(
  projects: ProjectData[],
  sort: ProjectSortValue = 'featured',
): ProjectData[] {
  return [...projects].sort((a, b) => {
    if (sort === 'newest') {
      const diff = toTimestamp(b.startDate) - toTimestamp(a.startDate);
      if (diff !== 0) return diff;
      return a.order - b.order;
    }

    if (a.featured !== b.featured) {
      return a.featured ? -1 : 1;
    }
    if (a.order !== b.order) {
      return a.order - b.order;
    }
    return toTimestamp(b.startDate) - toTimestamp(a.startDate);
  });
}

/**
 * Extracts unique sorted technology names, tags, and type counts for directory filters.
 */
export function extractProjectFilterFacets(projects: ProjectData[]): ProjectFilterFacets {
  const techSet = new Set<string>();
  const tagSet = new Set<string>();
  let live = 0;
  let personal = 0;

  for (const project of projects) {
    if (project.type === 'live') live += 1;
    else personal += 1;

    for (const tech of project.techStack) {
      techSet.add(tech.name);
    }
    for (const tag of project.tags) {
      tagSet.add(tag);
    }
  }

  return {
    techs: Array.from(techSet).sort((a, b) => a.localeCompare(b)),
    tags: Array.from(tagSet).sort((a, b) => a.localeCompare(b)),
    counts: {
      all: projects.length,
      live,
      personal,
    },
  };
}

/**
 * Applies type, tag, tech, search query, featured, sort, and pagination to projects.
 */
export function queryProjects(
  allProjects: ProjectData[],
  query: Partial<ProjectsListQuery> = {},
): PaginatedProjectsResult {
  const type = query.type ?? 'all';
  const sort = query.sort ?? 'featured';
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, query.limit ?? 9);
  const normalizedQ = query.q?.trim().toLowerCase() ?? '';
  const normalizedTag = query.tag?.trim().toLowerCase() ?? '';
  const normalizedTech = query.tech?.trim().toLowerCase() ?? '';

  const facets = extractProjectFilterFacets(allProjects);

  const filtered = allProjects.filter((project) => {
    if (type !== 'all' && project.type !== type) return false;
    if (query.featured !== undefined && project.featured !== query.featured) return false;

    if (normalizedTag) {
      const hasTag = project.tags.some((t) => t.toLowerCase() === normalizedTag);
      if (!hasTag) return false;
    }

    if (normalizedTech) {
      const hasTech = project.techStack.some(
        (tech) =>
          tech.name.toLowerCase() === normalizedTech ||
          tech.iconKey.toLowerCase() === normalizedTech,
      );
      if (!hasTech) return false;
    }

    if (normalizedQ) {
      const haystack = [
        project.title,
        project.tagline,
        project.company,
        project.clientOrDomain,
        ...project.tags,
        ...project.techStack.map((t) => t.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQ)) return false;
    }

    return true;
  });

  const sorted = sortProjects(filtered, sort);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * limit;
  const items = sorted.slice(startIndex, startIndex + limit);

  return {
    items,
    facets,
    page: safePage,
    limit,
    total,
    totalPages,
  };
}

/**
 * Groups a project's tech stack by category preserving first-seen category order.
 */
export function groupTechStackByCategory(
  techStack: ProjectTechItemData[],
): Array<{ category: string; items: ProjectTechItemData[] }> {
  const map = new Map<string, ProjectTechItemData[]>();
  for (const item of techStack) {
    const key = item.category.trim() || 'Other';
    const existing = map.get(key) ?? [];
    existing.push(item);
    map.set(key, existing);
  }
  return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
}

/**
 * Finds related projects ranked by shared tags (weight 2) and shared tech stack items (weight 1).
 */
export function findRelatedProjects(
  current: ProjectData,
  allProjects: ProjectData[],
  limit = 3,
): ProjectData[] {
  const currentTags = new Set(current.tags.map((t) => t.toLowerCase()));
  const currentTechs = new Set(current.techStack.map((t) => t.name.toLowerCase()));

  return allProjects
    .filter((candidate) => candidate.slug !== current.slug)
    .map((candidate) => {
      let score = 0;
      for (const tag of candidate.tags) {
        if (currentTags.has(tag.toLowerCase())) score += 2;
      }
      for (const tech of candidate.techStack) {
        if (currentTechs.has(tech.name.toLowerCase())) score += 1;
      }
      if (candidate.type === current.type) score += 0.5;
      return { candidate, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.candidate.order - b.candidate.order)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

/**
 * Computes previous and next project links within the deterministically sorted catalog.
 */
export function findAdjacentProjects(
  currentSlug: string,
  allProjects: ProjectData[],
): { previousProject: ProjectNavLink | null; nextProject: ProjectNavLink | null } {
  const ordered = sortProjects(allProjects, 'featured');
  const idx = ordered.findIndex((p) => p.slug === currentSlug);
  if (idx === -1) {
    return { previousProject: null, nextProject: null };
  }

  const prev = idx > 0 ? ordered[idx - 1] : null;
  const next = idx < ordered.length - 1 ? ordered[idx + 1] : null;

  const toNav = (p: ProjectData | null | undefined): ProjectNavLink | null =>
    p
      ? {
          slug: p.slug,
          title: p.title,
          type: p.type,
          tagline: p.tagline,
        }
      : null;

  return {
    previousProject: toNav(prev),
    nextProject: toNav(next),
  };
}

/**
 * Formats project start/end dates (e.g. "Jun 2026 – Ongoing" or "Jan 2025 – Mar 2026").
 */
export function formatProjectDateRange(startDate: string, endDate: string | null): string {
  const startFormatted = formatMonthYear(startDate);
  if (!endDate || endDate.trim().toLowerCase() === 'ongoing' || endDate.trim().toLowerCase() === 'present') {
    return `${startFormatted} – Ongoing`;
  }
  return `${startFormatted} – ${formatMonthYear(endDate)}`;
}

/**
 * Extracts a safe YouTube video ID and returns a privacy-enhanced embed URL.
 * Returns null for any non-YouTube host or malformed ID to prevent XSS/SSRF.
 */
export function parseSafeYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0] ?? '';
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') ?? '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      }
    } else {
      return null;
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return null;
    }

    return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
  } catch {
    return null;
  }
}

/**
 * Validates that a Cloudinary video URL points strictly to HTTPS res.cloudinary.com.
 */
export function isSafeCloudinaryVideoUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
}

/**
 * Returns only the Table of Contents entries for sections that actually have content on this project.
 */
export function getAvailableProjectTocItems(project: ProjectData): ProjectTocItem[] {
  const hasSection: Record<string, boolean> = {
    overview: project.overview.trim().length > 0,
    'key-features': project.keyFeatures.length > 0,
    'problem-statement': project.problemStatement.trim().length > 0,
    'role-responsibilities':
      project.myRole.trim().length > 0 || project.responsibilities.length > 0,
    contributions: project.contributions.length > 0,
    architecture: Boolean(
      project.architecture &&
        (project.architecture.summary.trim().length > 0 ||
          project.architecture.diagramImage.trim().length > 0),
    ),
    'tech-stack': project.techStack.length > 0,
    challenges: project.challenges.length > 0,
    results: project.metrics.length > 0,
    'demo-video': Boolean(project.demoVideo?.url),
    gallery: project.gallery.length > 0,
    learnings: project.learnings.length > 0,
    'future-improvements': project.futureImprovements.length > 0,
    testimonials: project.testimonials.length > 0,
    faqs: project.faqs.length > 0,
  };

  return PROJECT_DETAIL_TOC_DEFINITIONS.filter((item) => Boolean(hasSection[item.id]));
}

/**
 * Builds Schema.org FAQPage JSON-LD for SEO rich snippets on project detail pages.
 */
export function buildProjectFaqJsonLd(faqs: ProjectFaqData[]): Record<string, unknown> | null {
  if (faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}
