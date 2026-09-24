import type { z } from 'zod';
import type {
  projectArchitectureSchema,
  projectChallengeSchema,
  projectContributionSchema,
  projectCoverSchema,
  projectDemoVideoSchema,
  projectFaqSchema,
  projectGalleryItemSchema,
  projectInputSchema,
  projectMetricSchema,
  projectSchema,
  projectsListQuerySchema,
  projectTechItemSchema,
  projectTestimonialSchema,
} from '@/lib/validators/projects';

export type ProjectCoverData = z.infer<typeof projectCoverSchema>;
export type ProjectTechItemData = z.infer<typeof projectTechItemSchema>;
export type ProjectContributionData = z.infer<typeof projectContributionSchema>;
export type ProjectArchitectureData = z.infer<typeof projectArchitectureSchema>;
export type ProjectChallengeData = z.infer<typeof projectChallengeSchema>;
export type ProjectMetricData = z.infer<typeof projectMetricSchema>;
export type ProjectGalleryItemData = z.infer<typeof projectGalleryItemSchema>;
export type ProjectDemoVideoData = z.infer<typeof projectDemoVideoSchema>;
export type ProjectFaqData = z.infer<typeof projectFaqSchema>;
export type ProjectTestimonialData = z.infer<typeof projectTestimonialSchema>;

export type ProjectInput = z.infer<typeof projectInputSchema>;
export type ProjectData = z.infer<typeof projectSchema>;
export type ProjectsListQuery = z.infer<typeof projectsListQuerySchema>;

export interface ProjectSummaryCardData {
  id: string;
  title: string;
  slug: string;
  type: ProjectData['type'];
  tagline: string;
  featured: boolean;
  order: number;
  cover: ProjectCoverData;
  startDate: string;
  endDate: string | null;
  company: string;
  clientOrDomain: string;
  techStack: ProjectTechItemData[];
  tags: string[];
}

export interface ProjectNavLink {
  slug: string;
  title: string;
  type: ProjectData['type'];
  tagline: string;
}

export interface ProjectFilterFacets {
  techs: string[];
  tags: string[];
  counts: {
    all: number;
    live: number;
    personal: number;
  };
}

export interface PaginatedProjectsResult {
  items: ProjectData[];
  facets: ProjectFilterFacets;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProjectDetailPayload {
  project: ProjectData;
  relatedProjects: ProjectData[];
  previousProject: ProjectNavLink | null;
  nextProject: ProjectNavLink | null;
  viewCount: number;
}
