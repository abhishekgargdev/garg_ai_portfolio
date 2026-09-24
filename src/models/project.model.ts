import mongoose, { Schema, type Model } from 'mongoose';
import {
  PROJECT_DEMO_VIDEO_TYPES,
  PROJECT_GALLERY_MEDIA_TYPES,
  PROJECT_TYPES,
  type ProjectTypeValue,
} from '@/constants/projects';
import sampleProjectsRaw from '@/data/samples/projects.json';
import { slugifyProjectTitle } from '@/lib/projects';
import { projectSchema } from '@/lib/validators/projects';
import { createPortfolioSchema, type BaseDocumentFields } from '@/models/base';
import type {
  ProjectArchitectureData,
  ProjectChallengeData,
  ProjectContributionData,
  ProjectCoverData,
  ProjectData,
  ProjectDemoVideoData,
  ProjectFaqData,
  ProjectGalleryItemData,
  ProjectMetricData,
  ProjectTechItemData,
  ProjectTestimonialData,
} from '@/types/projects';

export interface ProjectDocument extends BaseDocumentFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  slug: string;
  type: ProjectTypeValue;
  tagline: string;
  featured: boolean;
  cover: ProjectCoverData;
  startDate: string;
  endDate: string | null;
  company: string;
  clientOrDomain: string;
  projectUrl: string | null;
  repoUrl: string | null;
  techStack: ProjectTechItemData[];
  tags: string[];
  overview: string;
  problemStatement: string;
  myRole: string;
  responsibilities: string[];
  contributions: ProjectContributionData[];
  architecture: ProjectArchitectureData | null;
  keyFeatures: string[];
  challenges: ProjectChallengeData[];
  metrics: ProjectMetricData[];
  teamSize: string;
  duration: string;
  learnings: string[];
  futureImprovements: string[];
  gallery: ProjectGalleryItemData[];
  demoVideo: ProjectDemoVideoData | null;
  faqs: ProjectFaqData[];
  testimonials: ProjectTestimonialData[];
}

const projectCoverMongooseSchema = new Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const projectTechMongooseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    iconKey: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const projectContributionMongooseSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    impact: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const projectArchitectureMongooseSchema = new Schema(
  {
    summary: { type: String, default: '', trim: true },
    diagramImage: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const projectChallengeMongooseSchema = new Schema(
  {
    challenge: { type: String, required: true, trim: true },
    solution: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const projectMetricMongooseSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const projectGalleryMongooseSchema = new Schema(
  {
    type: { type: String, enum: PROJECT_GALLERY_MEDIA_TYPES, default: 'image' },
    url: { type: String, required: true, trim: true },
    caption: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const projectDemoVideoMongooseSchema = new Schema(
  {
    type: { type: String, enum: PROJECT_DEMO_VIDEO_TYPES, required: true },
    url: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const projectFaqMongooseSchema = new Schema(
  {
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const projectTestimonialMongooseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    company: { type: String, default: '', trim: true },
    quote: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const projectMongooseSchema = createPortfolioSchema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    type: { type: String, enum: PROJECT_TYPES, required: true, index: true },
    tagline: { type: String, required: true, trim: true, maxlength: 220 },
    featured: { type: Boolean, default: false, index: true },
    cover: { type: projectCoverMongooseSchema, required: true },
    startDate: { type: String, required: true, trim: true },
    endDate: { type: String, default: null, trim: true },
    company: { type: String, default: '', trim: true },
    clientOrDomain: { type: String, default: '', trim: true },
    projectUrl: { type: String, default: null, trim: true },
    repoUrl: { type: String, default: null, trim: true },
    techStack: { type: [projectTechMongooseSchema], default: [] },
    tags: { type: [String], default: [], index: true },
    overview: { type: String, default: '' },
    problemStatement: { type: String, default: '' },
    myRole: { type: String, default: '', trim: true },
    responsibilities: { type: [String], default: [] },
    contributions: { type: [projectContributionMongooseSchema], default: [] },
    architecture: { type: projectArchitectureMongooseSchema, default: null },
    keyFeatures: { type: [String], default: [] },
    challenges: { type: [projectChallengeMongooseSchema], default: [] },
    metrics: { type: [projectMetricMongooseSchema], default: [] },
    teamSize: { type: String, default: '', trim: true },
    duration: { type: String, default: '', trim: true },
    learnings: { type: [String], default: [] },
    futureImprovements: { type: [String], default: [] },
    gallery: { type: [projectGalleryMongooseSchema], default: [] },
    demoVideo: { type: projectDemoVideoMongooseSchema, default: null },
    faqs: { type: [projectFaqMongooseSchema], default: [] },
    testimonials: { type: [projectTestimonialMongooseSchema], default: [] },
  },
  { collection: 'projects' },
);

projectMongooseSchema.index({ status: 1, visible: 1, type: 1, featured: -1, order: 1 });

projectMongooseSchema.pre('validate', function autoGenerateSlug() {
  if (!this.slug && this.title) {
    this.slug = slugifyProjectTitle(String(this.title));
  }
});

export const DEFAULT_PROJECTS: ProjectData[] = (
  sampleProjectsRaw as unknown[]
).reduce<ProjectData[]>((acc, item) => {
  const parsed = projectSchema.safeParse(item);
  if (parsed.success) {
    acc.push(parsed.data);
  }
  return acc;
}, []);

export const ProjectModel: Model<ProjectDocument> =
  (mongoose.models.Project as Model<ProjectDocument>) ||
  mongoose.model<ProjectDocument>('Project', projectMongooseSchema);
