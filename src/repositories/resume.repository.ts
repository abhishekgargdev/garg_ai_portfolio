import crypto from 'node:crypto';
import mongoose from 'mongoose';
import type { ResumeCountryCode, ResumeMode, ResumeTemplateKey } from '@/constants/resume';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { ResumeVersionModel, type ResumeVersionDocument } from '@/models/resume-version.model';
import type {
  AtsCheckReport,
  JdAnalysisResult,
  ResumeSelectedContent,
  ResumeStyleConfig,
  ResumeVersionRecord,
} from '@/types/resume';

export interface CreateResumeVersionInput {
  title: string;
  targetRole: string;
  company: string;
  country: ResumeCountryCode;
  mode: ResumeMode;
  jdText: string;
  jdUrl: string;
  jdAnalysis: JdAnalysisResult | null;
  selectedContent: ResumeSelectedContent;
  style: ResumeStyleConfig;
  templateKey: ResumeTemplateKey;
  pdfUrl: string;
  pdfPublicId: string;
  filename: string;
  matchScore: number;
  atsReport: AtsCheckReport | null;
  coverLetter?: string;
  isDefault?: boolean;
}

const globalStore = globalThis as unknown as {
  __agMemoryResumeVersions?: ResumeVersionRecord[];
};

function getMemoryVersions(): ResumeVersionRecord[] {
  if (!globalStore.__agMemoryResumeVersions) {
    globalStore.__agMemoryResumeVersions = [];
  }
  return globalStore.__agMemoryResumeVersions;
}

function toIso(val: Date | string | undefined): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function mapDoc(doc: ResumeVersionDocument): ResumeVersionRecord {
  return {
    id: String(doc._id),
    title: doc.title,
    targetRole: doc.targetRole,
    company: doc.company || '',
    country: doc.country,
    mode: doc.mode,
    jdText: doc.jdText || '',
    jdUrl: doc.jdUrl || '',
    jdAnalysis: doc.jdAnalysis ?? null,
    selectedContent: doc.selectedContent,
    style: doc.style,
    templateKey: doc.templateKey,
    pdfUrl: doc.pdfUrl || '',
    pdfPublicId: doc.pdfPublicId || '',
    filename: doc.filename || '',
    matchScore: doc.matchScore ?? 0,
    atsReport: doc.atsReport ?? null,
    coverLetter: doc.coverLetter || '',
    isDefault: Boolean(doc.isDefault),
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

export const resumeRepository = {
  async list(searchQuery?: string): Promise<ResumeVersionRecord[]> {
    const q = (searchQuery ?? '').trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      const items = [...getMemoryVersions()].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
      if (!q) return items;
      return items.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.targetRole.toLowerCase().includes(q) ||
          v.company.toLowerCase().includes(q) ||
          v.country.toLowerCase().includes(q),
      );
    }

    await connectDB();
    const filter: Record<string, unknown> = {};
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { title: regex },
        { targetRole: regex },
        { company: regex },
        { country: regex },
      ];
    }

    const docs = await ResumeVersionModel.find(filter)
      .sort({ isDefault: -1, createdAt: -1 })
      .limit(100)
      .lean<ResumeVersionDocument[]>();

    return docs.map(mapDoc);
  },

  async findById(id: string): Promise<ResumeVersionRecord | null> {
    if (!isDatabaseConfigured()) {
      return getMemoryVersions().find((v) => v.id === id) ?? null;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ResumeVersionModel.findById(id).lean<ResumeVersionDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async findDefault(): Promise<ResumeVersionRecord | null> {
    if (!isDatabaseConfigured()) {
      return getMemoryVersions().find((v) => v.isDefault) ?? null;
    }
    await connectDB();
    const doc = await ResumeVersionModel.findOne({ isDefault: true }).lean<ResumeVersionDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async create(input: CreateResumeVersionInput): Promise<ResumeVersionRecord> {
    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const record: ResumeVersionRecord = {
        id: `rv-${crypto.randomBytes(6).toString('hex')}`,
        title: input.title,
        targetRole: input.targetRole,
        company: input.company,
        country: input.country,
        mode: input.mode,
        jdText: input.jdText,
        jdUrl: input.jdUrl,
        jdAnalysis: input.jdAnalysis,
        selectedContent: input.selectedContent,
        style: input.style,
        templateKey: input.templateKey,
        pdfUrl: input.pdfUrl,
        pdfPublicId: input.pdfPublicId,
        filename: input.filename,
        matchScore: input.matchScore,
        atsReport: input.atsReport,
        coverLetter: input.coverLetter ?? '',
        isDefault: Boolean(input.isDefault),
        createdAt: now,
        updatedAt: now,
      };
      getMemoryVersions().unshift(record);
      return record;
    }

    await connectDB();
    const created = await ResumeVersionModel.create({
      ...input,
      coverLetter: input.coverLetter ?? '',
      isDefault: Boolean(input.isDefault),
    });
    return mapDoc(created.toObject());
  },

  async updateFields(
    id: string,
    patch: Partial<
      Pick<
        ResumeVersionRecord,
        'title' | 'coverLetter' | 'pdfUrl' | 'pdfPublicId' | 'isDefault' | 'atsReport'
      >
    >,
  ): Promise<ResumeVersionRecord | null> {
    if (!isDatabaseConfigured()) {
      const list = getMemoryVersions();
      const idx = list.findIndex((v) => v.id === id);
      if (idx === -1) return null;
      list[idx] = {
        ...list[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      return list[idx];
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const updated = await ResumeVersionModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true },
    ).lean<ResumeVersionDocument | null>();
    return updated ? mapDoc(updated) : null;
  },

  async setDefault(id: string): Promise<ResumeVersionRecord | null> {
    if (!isDatabaseConfigured()) {
      const list = getMemoryVersions();
      const target = list.find((v) => v.id === id);
      if (!target) return null;
      const now = new Date().toISOString();
      for (const item of list) {
        item.isDefault = item.id === id;
        item.updatedAt = now;
      }
      return target;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const existing = await ResumeVersionModel.findById(id).lean<ResumeVersionDocument | null>();
    if (!existing) return null;

    await ResumeVersionModel.updateMany(
      { _id: { $ne: existing._id }, isDefault: true },
      { $set: { isDefault: false } },
    );
    const updated = await ResumeVersionModel.findByIdAndUpdate(
      existing._id,
      { $set: { isDefault: true } },
      { new: true },
    ).lean<ResumeVersionDocument | null>();
    return updated ? mapDoc(updated) : null;
  },

  async delete(id: string): Promise<ResumeVersionRecord | null> {
    if (!isDatabaseConfigured()) {
      const list = getMemoryVersions();
      const idx = list.findIndex((v) => v.id === id);
      if (idx === -1) return null;
      const [removed] = list.splice(idx, 1);
      return removed;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const removed = await ResumeVersionModel.findByIdAndDelete(id).lean<ResumeVersionDocument | null>();
    return removed ? mapDoc(removed) : null;
  },
};
