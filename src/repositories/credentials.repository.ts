import { connectDB } from '@/lib/db';
import {
  AchievementItemModel,
  type AchievementItemDocument,
} from '@/models/achievement.model';
import {
  CertificationItemModel,
  type CertificationItemDocument,
} from '@/models/certification.model';
import {
  EducationItemModel,
  type EducationItemDocument,
} from '@/models/education.model';
import {
  ExperienceItemModel,
  type ExperienceItemDocument,
} from '@/models/experience.model';
import {
  TestimonialItemModel,
  type TestimonialItemDocument,
} from '@/models/testimonial.model';
import type {
  AchievementItemData,
  AchievementQuery,
  CertificationItemData,
  CertificationQuery,
  EducationItemData,
  ExperienceItemData,
  TestimonialItemData,
  TestimonialQuery,
} from '@/types/credentials';

function toIsoString(value: Date | string | null | undefined): string {
  if (!value) return '';
  return value instanceof Date ? value.toISOString() : String(value);
}

export const credentialsRepository = {
  async listPublishedExperience(): Promise<ExperienceItemData[]> {
    await connectDB();
    const docs = await ExperienceItemModel.find({ status: 'published', visible: true })
      .sort({ order: 1, start: -1 })
      .lean<ExperienceItemDocument[]>();

    return docs.map((doc) => ({
      id: String(doc._id),
      company: doc.company,
      logo: doc.logo ?? '',
      role: doc.role,
      employmentType: doc.employmentType ?? 'full-time',
      location: doc.location,
      start: toIsoString(doc.start),
      end: doc.end ? toIsoString(doc.end) : null,
      summary: doc.summary,
      achievements: Array.isArray(doc.achievements) ? doc.achievements : [],
      technologies: Array.isArray(doc.technologies) ? doc.technologies : [],
      projectsLinked: Array.isArray(doc.projectsLinked) ? doc.projectsLinked : [],
      promotions: Array.isArray(doc.promotions) ? doc.promotions : [],
      companyUrl: doc.companyUrl ?? '',
      order: typeof doc.order === 'number' ? doc.order : 0,
    }));
  },

  async listPublishedEducation(): Promise<EducationItemData[]> {
    await connectDB();
    const docs = await EducationItemModel.find({ status: 'published', visible: true })
      .sort({ order: 1, start: -1 })
      .lean<EducationItemDocument[]>();

    return docs.map((doc) => ({
      id: String(doc._id),
      institution: doc.institution,
      degree: doc.degree,
      field: doc.field,
      start: toIsoString(doc.start),
      end: doc.end ? toIsoString(doc.end) : null,
      grade: doc.grade ?? '',
      description: doc.description,
      logo: doc.logo ?? '',
      coursework: Array.isArray(doc.coursework) ? doc.coursework : [],
      order: typeof doc.order === 'number' ? doc.order : 0,
    }));
  },

  async listPublishedCertifications(
    query: Partial<CertificationQuery> = {},
  ): Promise<CertificationItemData[]> {
    await connectDB();
    const filter: Record<string, unknown> = { status: 'published', visible: true };
    if (query.issuer) {
      filter.issuer = query.issuer;
    }

    const sortDir = query.sort === 'oldest' ? 1 : -1;
    const docs = await CertificationItemModel.find(filter)
      .sort({ issueDate: sortDir, order: 1 })
      .lean<CertificationItemDocument[]>();

    return docs.map((doc) => ({
      id: String(doc._id),
      title: doc.title,
      issuer: doc.issuer,
      issuerLogo: doc.issuerLogo ?? '',
      issueDate: toIsoString(doc.issueDate),
      expiryDate: doc.expiryDate ? toIsoString(doc.expiryDate) : null,
      credentialId: doc.credentialId ?? '',
      credentialUrl: doc.credentialUrl ?? '',
      image: doc.image ?? '',
      skills: Array.isArray(doc.skills) ? doc.skills : [],
      order: typeof doc.order === 'number' ? doc.order : 0,
    }));
  },

  async listPublishedAchievements(
    query: AchievementQuery = {},
  ): Promise<AchievementItemData[]> {
    await connectDB();
    const filter: Record<string, unknown> = { status: 'published', visible: true };
    if (query.category) {
      filter.category = query.category;
    }

    const docs = await AchievementItemModel.find(filter)
      .sort({ order: 1, date: -1 })
      .lean<AchievementItemDocument[]>();

    return docs.map((doc) => ({
      id: String(doc._id),
      title: doc.title,
      description: doc.description,
      date: toIsoString(doc.date),
      metric: doc.metric ? { value: doc.metric.value, label: doc.metric.label } : null,
      category: doc.category ?? 'engineering',
      image: doc.image ?? '',
      link: doc.link ?? '',
      order: typeof doc.order === 'number' ? doc.order : 0,
    }));
  },

  async listPublishedTestimonials(
    query: TestimonialQuery = {},
  ): Promise<TestimonialItemData[]> {
    await connectDB();
    const filter: Record<string, unknown> = { status: 'published', visible: true };
    if (typeof query.featured === 'boolean') {
      filter.featured = query.featured;
    }

    const docs = await TestimonialItemModel.find(filter)
      .sort({ featured: -1, order: 1, createdAt: -1 })
      .lean<TestimonialItemDocument[]>();

    return docs.map((doc) => ({
      id: String(doc._id),
      name: doc.name,
      role: doc.role,
      company: doc.company,
      avatar: doc.avatar ?? '',
      quote: doc.quote,
      rating: typeof doc.rating === 'number' ? doc.rating : 5,
      relation: doc.relation ?? 'colleague',
      linkedinUrl: doc.linkedinUrl ?? '',
      featured: Boolean(doc.featured),
      order: typeof doc.order === 'number' ? doc.order : 0,
    }));
  },
};
