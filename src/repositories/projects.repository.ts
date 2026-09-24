import { connectDB } from '@/lib/db';
import { PageViewModel } from '@/models/page-view.model';
import { ProjectModel, type ProjectDocument } from '@/models/project.model';
import type { ProjectData } from '@/types/projects';

function mapDocToDto(doc: ProjectDocument): ProjectData {
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    type: doc.type,
    tagline: doc.tagline,
    status: doc.status === 'draft' ? 'draft' : 'published',
    featured: Boolean(doc.featured),
    order: typeof doc.order === 'number' ? doc.order : 0,
    cover: {
      url: doc.cover?.url ?? '/images/project-ai-chatbot-cover.jpg',
      publicId: doc.cover?.publicId ?? '',
    },
    startDate: doc.startDate,
    endDate: doc.endDate ?? null,
    company: doc.company ?? '',
    clientOrDomain: doc.clientOrDomain ?? '',
    projectUrl: doc.projectUrl ?? null,
    repoUrl: doc.repoUrl ?? null,
    techStack: Array.isArray(doc.techStack) ? doc.techStack : [],
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    overview: doc.overview ?? '',
    problemStatement: doc.problemStatement ?? '',
    myRole: doc.myRole ?? '',
    responsibilities: Array.isArray(doc.responsibilities) ? doc.responsibilities : [],
    contributions: Array.isArray(doc.contributions) ? doc.contributions : [],
    architecture: doc.architecture
      ? {
          summary: doc.architecture.summary ?? '',
          diagramImage: doc.architecture.diagramImage ?? '',
        }
      : null,
    keyFeatures: Array.isArray(doc.keyFeatures) ? doc.keyFeatures : [],
    challenges: Array.isArray(doc.challenges) ? doc.challenges : [],
    metrics: Array.isArray(doc.metrics) ? doc.metrics : [],
    teamSize: doc.teamSize ?? '',
    duration: doc.duration ?? '',
    learnings: Array.isArray(doc.learnings) ? doc.learnings : [],
    futureImprovements: Array.isArray(doc.futureImprovements) ? doc.futureImprovements : [],
    gallery: Array.isArray(doc.gallery) ? doc.gallery : [],
    demoVideo: doc.demoVideo
      ? {
          type: doc.demoVideo.type,
          url: doc.demoVideo.url,
        }
      : null,
    faqs: Array.isArray(doc.faqs) ? doc.faqs : [],
    testimonials: Array.isArray(doc.testimonials) ? doc.testimonials : [],
  };
}

export const projectsRepository = {
  /**
   * Lists all published, visible projects ordered by featured desc, explicit order asc.
   */
  async listPublished(): Promise<ProjectData[]> {
    await connectDB();

    const docs = await ProjectModel.find({
      status: 'published',
      visible: true,
    })
      .sort({ featured: -1, order: 1, createdAt: -1 })
      .lean<ProjectDocument[]>();

    return docs.map(mapDocToDto);
  },

  /**
   * Finds a single published project by its unique slug.
   */
  async findPublishedBySlug(slug: string): Promise<ProjectData | null> {
    await connectDB();

    const doc = await ProjectModel.findOne({
      slug: slug.toLowerCase(),
      status: 'published',
      visible: true,
    }).lean<ProjectDocument | null>();

    return doc ? mapDocToDto(doc) : null;
  },

  /**
   * Counts recorded page views for a project detail path (`/projects/${slug}`).
   */
  async countProjectViews(slug: string): Promise<number> {
    await connectDB();
    return PageViewModel.countDocuments({ path: `/projects/${slug}` });
  },
};
