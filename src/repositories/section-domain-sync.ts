import mongoose, { type Model } from 'mongoose';
import {
  AchievementItemModel,
  ArticleModel,
  BeyondItemModel,
  CertificationItemModel,
  EducationItemModel,
  ExperienceItemModel,
  JourneyItemModel,
  ProjectModel,
  SkillCategoryModel,
  TestimonialItemModel,
} from '@/models';
import { calculateReadingTime } from '@/lib/articles';
import { logger } from '@/lib/logger';
import type { ContentStatus, SectionDocumentBase } from '@/types/section';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyMongooseModel = Model<any>;

interface DomainModelSpec {
  model: AnyMongooseModel;
  naturalFilter: (doc: Record<string, unknown>) => Record<string, unknown> | null;
  mapFields: (
    payload: Record<string, unknown>,
    meta: { status: ContentStatus; visible: boolean; order: number },
  ) => Record<string, unknown>;
}

function parseDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  const ts = Date.parse(String(val));
  return Number.isNaN(ts) ? null : new Date(ts);
}

function parseDateRequired(val: unknown, fallback = new Date()): Date {
  return parseDateOrNull(val) ?? fallback;
}

function stringVal(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function stripSectionMeta(doc: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...doc };
  delete copy._id;
  delete copy.id;
  delete copy.sectionKey;
  delete copy.status;
  delete copy.visible;
  delete copy.order;
  delete copy.version;
  delete copy.versions;
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy;
}

const DOMAIN_SPECS: Record<string, DomainModelSpec> = {
  beyond: {
    model: BeyondItemModel,
    naturalFilter: (doc) => {
      const title = stringVal(doc.title);
      return title ? { title } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      category: stringVal(payload.category) || 'hobby',
      title: stringVal(payload.title),
      description: stringVal(payload.description),
      images: Array.isArray(payload.images) ? payload.images : [],
      link: stringVal(payload.link),
      featured: Boolean(payload.featured),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  journey: {
    model: JourneyItemModel,
    naturalFilter: (doc) => {
      const title = stringVal(doc.title);
      const period = stringVal(doc.period);
      if (title && period) return { title, period };
      return title ? { title } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      period: stringVal(payload.period),
      title: stringVal(payload.title),
      story: stringVal(payload.story),
      milestoneType: stringVal(payload.milestoneType) || 'career',
      image: payload.image && typeof payload.image === 'object' ? payload.image : null,
      tags: Array.isArray(payload.tags) ? payload.tags : [],
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  experience: {
    model: ExperienceItemModel,
    naturalFilter: (doc) => {
      const company = stringVal(doc.company);
      const role = stringVal(doc.role);
      return company && role ? { company, role } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      start: parseDateRequired(payload.start),
      end: parseDateOrNull(payload.end),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  education: {
    model: EducationItemModel,
    naturalFilter: (doc) => {
      const institution = stringVal(doc.institution);
      const degree = stringVal(doc.degree);
      return institution && degree ? { institution, degree } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      start: parseDateRequired(payload.start),
      end: parseDateOrNull(payload.end),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  certifications: {
    model: CertificationItemModel,
    naturalFilter: (doc) => {
      const title = stringVal(doc.title);
      const issuer = stringVal(doc.issuer);
      return title && issuer ? { title, issuer } : title ? { title } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      issueDate: parseDateRequired(payload.issueDate),
      expiryDate: parseDateOrNull(payload.expiryDate),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  achievements: {
    model: AchievementItemModel,
    naturalFilter: (doc) => {
      const title = stringVal(doc.title);
      return title ? { title } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      date: parseDateRequired(payload.date),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  testimonials: {
    model: TestimonialItemModel,
    naturalFilter: (doc) => {
      const name = stringVal(doc.name);
      const company = stringVal(doc.company);
      return name && company ? { name, company } : name ? { name } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  projects: {
    model: ProjectModel,
    naturalFilter: (doc) => {
      const slug = stringVal(doc.slug).toLowerCase();
      if (slug) return { slug };
      const title = stringVal(doc.title);
      return title ? { title } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      slug: stringVal(payload.slug).toLowerCase(),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },

  articles: {
    model: ArticleModel,
    naturalFilter: (doc) => {
      const slug = stringVal(doc.slug).toLowerCase();
      if (slug) return { slug };
      const title = stringVal(doc.title);
      return title ? { title } : null;
    },
    mapFields: (payload, meta) => {
      const contentMarkdown = stringVal(payload.contentMarkdown);
      return {
        ...stripSectionMeta(payload),
        slug: stringVal(payload.slug).toLowerCase(),
        contentMarkdown,
        content: stringVal(payload.content) || contentMarkdown,
        readingTime:
          typeof payload.readingTime === 'number' && payload.readingTime > 0
            ? payload.readingTime
            : calculateReadingTime(contentMarkdown),
        publishedAt:
          parseDateOrNull(payload.publishedAt) ??
          (meta.status === 'published' ? new Date() : null),
        status: meta.status,
        visible: meta.visible,
      };
    },
  },

  skills: {
    model: SkillCategoryModel,
    naturalFilter: (doc) => {
      const name = stringVal(doc.name);
      return name ? { name } : null;
    },
    mapFields: (payload, meta) => ({
      ...stripSectionMeta(payload),
      status: meta.status,
      visible: meta.visible,
      order: meta.order,
    }),
  },
};

function getSpec(sectionKey: string): DomainModelSpec | null {
  return DOMAIN_SPECS[sectionKey.toLowerCase()] ?? null;
}

async function findDomainDocId(
  spec: DomainModelSpec,
  sectionDocId: string | undefined,
  candidates: Array<Record<string, unknown> | null | undefined>,
): Promise<mongoose.Types.ObjectId | null> {
  if (sectionDocId && mongoose.Types.ObjectId.isValid(sectionDocId)) {
    const byId = await spec.model
      .findById(sectionDocId)
      .select('_id')
      .lean<{ _id: mongoose.Types.ObjectId } | null>();
    if (byId?._id) return byId._id;
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    const filter = spec.naturalFilter(candidate);
    if (!filter) continue;
    const match = await spec.model
      .findOne(filter)
      .select('_id')
      .lean<{ _id: mongoose.Types.ObjectId } | null>();
    if (match?._id) return match._id;
  }

  return null;
}

/**
 * Keeps the dedicated domain Mongoose collections (consumed by public homepage and APIs)
 * in sync whenever records are modified through the unified Admin Section CMS.
 */
export async function syncDomainUpsert(
  sectionKey: string,
  nextDoc: SectionDocumentBase,
  previousDoc?: Record<string, unknown> | null,
): Promise<void> {
  const spec = getSpec(sectionKey);
  if (!spec) return;

  try {
    const fields = spec.mapFields(nextDoc, {
      status: nextDoc.status,
      visible: nextDoc.visible,
      order: nextDoc.order,
    });

    const existingId = await findDomainDocId(spec, nextDoc._id, [previousDoc, nextDoc]);
    if (existingId) {
      await spec.model.updateOne({ _id: existingId }, { $set: fields });
      return;
    }

    const createDoc =
      nextDoc._id && mongoose.Types.ObjectId.isValid(nextDoc._id)
        ? { _id: new mongoose.Types.ObjectId(nextDoc._id), ...fields }
        : fields;
    await spec.model.create(createDoc);
  } catch (err) {
    logger.warn('Failed to sync section upsert to domain collection', {
      sectionKey,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function syncDomainDelete(
  sectionKey: string,
  existingDoc: Record<string, unknown>,
  sectionDocId?: string,
): Promise<void> {
  const spec = getSpec(sectionKey);
  if (!spec) return;

  try {
    const existingId = await findDomainDocId(spec, sectionDocId, [existingDoc]);
    if (existingId) {
      await spec.model.deleteOne({ _id: existingId });
    }
  } catch (err) {
    logger.warn('Failed to sync section delete to domain collection', {
      sectionKey,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function syncDomainDeleteAll(sectionKey: string): Promise<void> {
  const spec = getSpec(sectionKey);
  if (!spec) return;

  try {
    await spec.model.deleteMany({});
  } catch (err) {
    logger.warn('Failed to sync deleteAll to domain collection', {
      sectionKey,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function syncDomainBulkAction(
  sectionKey: string,
  existingDocs: SectionDocumentBase[],
  action: 'publish' | 'draft' | 'show' | 'hide' | 'delete',
): Promise<void> {
  const spec = getSpec(sectionKey);
  if (!spec || existingDocs.length === 0) return;

  try {
    for (const doc of existingDocs) {
      if (action === 'delete') {
        await syncDomainDelete(sectionKey, doc, doc._id);
        continue;
      }

      const patch =
        action === 'publish'
          ? { status: 'published' }
          : action === 'draft'
            ? { status: 'draft' }
            : action === 'show'
              ? { visible: true }
              : { visible: false };

      const existingId = await findDomainDocId(spec, doc._id, [doc]);
      if (existingId) {
        await spec.model.updateOne({ _id: existingId }, { $set: patch });
      }
    }
  } catch (err) {
    logger.warn('Failed to sync bulk action to domain collection', {
      sectionKey,
      action,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function syncDomainReorder(
  sectionKey: string,
  orderedDocs: SectionDocumentBase[],
): Promise<void> {
  const spec = getSpec(sectionKey);
  if (!spec || orderedDocs.length === 0) return;

  try {
    for (let i = 0; i < orderedDocs.length; i += 1) {
      const doc = orderedDocs[i];
      const existingId = await findDomainDocId(spec, doc._id, [doc]);
      if (existingId) {
        await spec.model.updateOne({ _id: existingId }, { $set: { order: i } });
      }
    }
  } catch (err) {
    logger.warn('Failed to sync reorder to domain collection', {
      sectionKey,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
