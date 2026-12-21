import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { escapeRegex } from '@/lib/utils';
import { AppError } from '@/lib/errors';
import { buildNextVersionHistory, SectionItemModel, type SectionItemDocument } from '@/models';
import {
  syncDomainBulkAction,
  syncDomainDelete,
  syncDomainDeleteAll,
  syncDomainReorder,
  syncDomainUpsert,
} from '@/repositories/section-domain-sync';
import type { ContentStatus, SectionDocumentBase, VersionSnapshot } from '@/types/section';

export interface ListSectionOptions {
  sectionKey: string;
  search?: string;
  status?: 'all' | ContentStatus;
  skip: number;
  limit: number;
}

function serializeDoc(doc: SectionItemDocument): SectionDocumentBase {
  return {
    _id: String(doc._id),
    sectionKey: doc.sectionKey,
    status: doc.status,
    visible: doc.visible,
    order: doc.order,
    version: doc.version,
    versions: (doc.versions ?? []) as VersionSnapshot[],
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
    ...(doc.payload ?? {}),
  };
}

function assertValidObjectId(id: string): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw AppError.validation('Invalid document identifier');
  }
}

export const sectionRepository = {
  async listAdmin(options: ListSectionOptions): Promise<{
    items: SectionDocumentBase[];
    total: number;
  }> {
    await connectDB();
    const filter: Record<string, unknown> = { sectionKey: options.sectionKey };

    if (options.status && options.status !== 'all') {
      filter.status = options.status;
    }

    if (options.search && options.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(options.search.trim()), 'i');
      filter.$or = [
        { 'payload.title': regex },
        { 'payload.name': regex },
        { 'payload.summary': regex },
        { 'payload.subtitle': regex },
        { 'payload.role': regex },
        { 'payload.company': regex },
        { 'payload.category': regex },
        { 'payload.tags': regex },
      ];
    }

    const [docs, total] = await Promise.all([
      SectionItemModel.find(filter)
        .sort({ order: 1, createdAt: -1 })
        .skip(options.skip)
        .limit(options.limit)
        .lean<SectionItemDocument[]>(),
      SectionItemModel.countDocuments(filter),
    ]);

    return {
      items: docs.map(serializeDoc),
      total,
    };
  },

  async listPublic(sectionKey: string): Promise<SectionDocumentBase[]> {
    await connectDB();
    const docs = await SectionItemModel.find({
      sectionKey,
      status: 'published',
      visible: true,
    })
      .sort({ order: 1, createdAt: -1 })
      .lean<SectionItemDocument[]>();

    return docs.map(serializeDoc);
  },

  async findById(sectionKey: string, id: string): Promise<SectionDocumentBase | null> {
    assertValidObjectId(id);
    await connectDB();
    const doc = await SectionItemModel.findOne({ _id: id, sectionKey }).lean<SectionItemDocument>();
    return doc ? serializeDoc(doc) : null;
  },

  async create(
    sectionKey: string,
    payload: Record<string, unknown>,
    meta: { status?: ContentStatus; visible?: boolean; order?: number },
  ): Promise<SectionDocumentBase> {
    await connectDB();
    let order = meta.order;
    if (typeof order !== 'number') {
      const last = await SectionItemModel.findOne({ sectionKey })
        .sort({ order: -1 })
        .select('order')
        .lean<{ order?: number }>();
      order = (last?.order ?? -1) + 1;
    }

    const created = await SectionItemModel.create({
      sectionKey,
      payload,
      status: meta.status ?? 'draft',
      visible: meta.visible ?? true,
      order,
      version: 1,
      versions: [],
    });

    const createdDoc = serializeDoc(created.toObject() as SectionItemDocument);
    await syncDomainUpsert(sectionKey, createdDoc);
    return createdDoc;
  },

  async update(
    sectionKey: string,
    id: string,
    payload: Record<string, unknown>,
    meta: { status?: ContentStatus; visible?: boolean; order?: number },
  ): Promise<SectionDocumentBase> {
    assertValidObjectId(id);
    await connectDB();

    const existing = await SectionItemModel.findOne({ _id: id, sectionKey });
    if (!existing) {
      throw AppError.notFound('Item not found');
    }

    const { nextVersion, nextVersions } = buildNextVersionHistory(
      existing.versions,
      existing.version,
      {
        ...(existing.payload ?? {}),
        status: existing.status,
        visible: existing.visible,
        order: existing.order,
      },
    );

    const previousDoc = serializeDoc(existing.toObject() as SectionItemDocument);

    existing.payload = payload;
    if (meta.status !== undefined) existing.status = meta.status;
    if (meta.visible !== undefined) existing.visible = meta.visible;
    if (meta.order !== undefined) existing.order = meta.order;
    existing.version = nextVersion;
    existing.versions = nextVersions;

    await existing.save();
    const updatedDoc = serializeDoc(existing.toObject() as SectionItemDocument);
    await syncDomainUpsert(sectionKey, updatedDoc, previousDoc);
    return updatedDoc;
  },

  async revertToVersion(
    sectionKey: string,
    id: string,
    targetVersion: number,
  ): Promise<SectionDocumentBase> {
    assertValidObjectId(id);
    await connectDB();

    const existing = await SectionItemModel.findOne({ _id: id, sectionKey });
    if (!existing) {
      throw AppError.notFound('Item not found');
    }

    const snapshot = existing.versions.find((v) => v.version === targetVersion);
    if (!snapshot) {
      throw AppError.notFound(`Version ${targetVersion} not found in history`);
    }

    const restoredData = { ...snapshot.data };
    const restoredStatus =
      restoredData.status === 'published' || restoredData.status === 'draft'
        ? restoredData.status
        : existing.status;
    const restoredVisible =
      typeof restoredData.visible === 'boolean' ? restoredData.visible : existing.visible;
    const restoredOrder =
      typeof restoredData.order === 'number' ? restoredData.order : existing.order;

    delete restoredData.status;
    delete restoredData.visible;
    delete restoredData.order;
    delete restoredData.version;

    return this.update(sectionKey, id, restoredData, {
      status: restoredStatus,
      visible: restoredVisible,
      order: restoredOrder,
    });
  },

  async delete(sectionKey: string, id: string): Promise<void> {
    assertValidObjectId(id);
    await connectDB();
    const existing = await SectionItemModel.findOne({ _id: id, sectionKey }).lean<SectionItemDocument | null>();
    if (!existing) {
      throw AppError.notFound('Item not found');
    }
    await SectionItemModel.deleteOne({ _id: id, sectionKey });
    await syncDomainDelete(sectionKey, serializeDoc(existing), id);
  },

  async bulkUpdate(
    sectionKey: string,
    ids: string[],
    action: 'publish' | 'draft' | 'show' | 'hide' | 'delete',
  ): Promise<number> {
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) return 0;
    await connectDB();

    const targetDocs = (
      await SectionItemModel.find({ sectionKey, _id: { $in: validIds } }).lean<SectionItemDocument[]>()
    ).map(serializeDoc);

    if (action === 'delete') {
      const res = await SectionItemModel.deleteMany({ sectionKey, _id: { $in: validIds } });
      await syncDomainBulkAction(sectionKey, targetDocs, action);
      return res.deletedCount;
    }

    const updateFields: Record<string, unknown> =
      action === 'publish'
        ? { status: 'published' }
        : action === 'draft'
          ? { status: 'draft' }
          : action === 'show'
            ? { visible: true }
            : { visible: false };

    const res = await SectionItemModel.updateMany(
      { sectionKey, _id: { $in: validIds } },
      { $set: updateFields },
    );
    await syncDomainBulkAction(sectionKey, targetDocs, action);
    return res.modifiedCount;
  },

  async reorder(sectionKey: string, orderedIds: string[]): Promise<void> {
    const validIds = orderedIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) return;
    await connectDB();

    await SectionItemModel.bulkWrite(
      validIds.map((id, index) => ({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(id), sectionKey },
          update: { $set: { order: index } },
        },
      })),
    );

    const docs = await SectionItemModel.find({ sectionKey, _id: { $in: validIds } }).lean<
      SectionItemDocument[]
    >();
    const byId = new Map(docs.map((doc) => [String(doc._id), serializeDoc(doc)]));
    const orderedDocs = validIds
      .map((id) => byId.get(id))
      .filter((doc): doc is SectionDocumentBase => Boolean(doc));
    await syncDomainReorder(sectionKey, orderedDocs);
  },

  async exportAll(sectionKey: string): Promise<SectionDocumentBase[]> {
    await connectDB();
    const docs = await SectionItemModel.find({ sectionKey })
      .sort({ order: 1, createdAt: -1 })
      .lean<SectionItemDocument[]>();
    return docs.map(serializeDoc);
  },

  async findBySlug(sectionKey: string, slug: string): Promise<SectionDocumentBase | null> {
    await connectDB();
    const doc = await SectionItemModel.findOne({
      sectionKey,
      'payload.slug': slug.trim().toLowerCase(),
    }).lean<SectionItemDocument>();
    return doc ? serializeDoc(doc) : null;
  },

  async isSlugAvailable(
    sectionKey: string,
    slug: string,
    excludeId?: string,
  ): Promise<boolean> {
    await connectDB();
    const filter: Record<string, unknown> = {
      sectionKey,
      'payload.slug': slug.trim().toLowerCase(),
    };
    if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
      filter._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
    }
    const existing = await SectionItemModel.findOne(filter).select('_id').lean();
    return !existing;
  },

  async deleteAll(sectionKey: string): Promise<number> {
    await connectDB();
    const res = await SectionItemModel.deleteMany({ sectionKey });
    await syncDomainDeleteAll(sectionKey);
    return res.deletedCount;
  },

  async duplicate(sectionKey: string, id: string): Promise<SectionDocumentBase> {
    const existing = await this.findById(sectionKey, id);
    if (!existing) {
      throw AppError.notFound('Item not found');
    }

    const clonedPayload: Record<string, unknown> = { ...existing };
    delete clonedPayload._id;
    delete clonedPayload.sectionKey;
    delete clonedPayload.status;
    delete clonedPayload.visible;
    delete clonedPayload.order;
    delete clonedPayload.version;
    delete clonedPayload.versions;
    delete clonedPayload.createdAt;
    delete clonedPayload.updatedAt;

    if (typeof clonedPayload.title === 'string') {
      clonedPayload.title = `${clonedPayload.title} (Copy)`;
    } else if (typeof clonedPayload.name === 'string') {
      clonedPayload.name = `${clonedPayload.name} (Copy)`;
    }
    if (typeof clonedPayload.slug === 'string' && clonedPayload.slug.trim()) {
      clonedPayload.slug = `${clonedPayload.slug}-copy-${Date.now().toString(36).slice(-4)}`;
    }

    return this.create(sectionKey, clonedPayload, {
      status: 'draft',
      visible: false,
    });
  },
};
