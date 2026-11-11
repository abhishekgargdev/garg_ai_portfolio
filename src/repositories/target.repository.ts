import crypto from 'node:crypto';
import mongoose from 'mongoose';
import sampleTargetsJson from '@/data/samples/targets.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { TargetModel, type TargetContactSubdoc, type TargetDocument } from '@/models/target.model';
import type {
  TargetContactRecord,
  TargetCreateInput,
  TargetRecord,
  TargetUpdateInput,
} from '@/types/linkedin';

let memoryTargets: TargetRecord[] = structuredClone(sampleTargetsJson as TargetRecord[]);

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function normalizeContacts(
  contacts: Array<{
    id?: string;
    name: string;
    role?: string;
    linkedinUrl?: string;
    note?: string;
  }>,
): TargetContactSubdoc[] {
  return contacts.map((contact) => ({
    id: contact.id?.trim() || `ct-${crypto.randomUUID().slice(0, 8)}`,
    name: contact.name.trim(),
    role: contact.role?.trim() ?? '',
    linkedinUrl: contact.linkedinUrl?.trim() ?? '',
    note: contact.note?.trim() ?? '',
  }));
}

function mapTargetDoc(doc: TargetDocument): TargetRecord {
  return {
    id: String(doc._id),
    company: doc.company,
    website: doc.website ?? '',
    linkedinUrl: doc.linkedinUrl ?? '',
    careersUrl: doc.careersUrl ?? '',
    rolesOfInterest: Array.isArray(doc.rolesOfInterest) ? doc.rolesOfInterest : [],
    techStack: Array.isArray(doc.techStack) ? doc.techStack : [],
    priority: doc.priority,
    status: doc.status,
    notes: doc.notes ?? '',
    contacts: Array.isArray(doc.contacts)
      ? doc.contacts.map<TargetContactRecord>((c) => ({
          id: c.id,
          name: c.name,
          role: c.role ?? '',
          linkedinUrl: c.linkedinUrl ?? '',
          note: c.note ?? '',
        }))
      : [],
    rssFeeds: Array.isArray(doc.rssFeeds) ? doc.rssFeeds : [],
    lastNewsFetchedAt: toIsoOrNull(doc.lastNewsFetchedAt),
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

const PRIORITY_RANK: Record<TargetRecord['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export const targetRepository = {
  async listTargets(): Promise<TargetRecord[]> {
    if (!isDatabaseConfigured()) {
      return [...memoryTargets].sort(
        (a, b) =>
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
          Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
      );
    }

    await connectDB();
    const docs = await TargetModel.find({})
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean<TargetDocument[]>();

    if (docs.length === 0) {
      const seeded = await TargetModel.insertMany(
        (sampleTargetsJson as TargetRecord[]).map((item) => ({
          company: item.company,
          website: item.website,
          linkedinUrl: item.linkedinUrl,
          careersUrl: item.careersUrl,
          rolesOfInterest: item.rolesOfInterest,
          techStack: item.techStack,
          priority: item.priority,
          status: item.status,
          notes: item.notes,
          contacts: item.contacts,
          rssFeeds: item.rssFeeds,
          lastNewsFetchedAt: item.lastNewsFetchedAt ? new Date(item.lastNewsFetchedAt) : null,
        })),
      );
      return seeded
        .map(mapTargetDoc)
        .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
    }

    return docs
      .map(mapTargetDoc)
      .sort(
        (a, b) =>
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
          Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
      );
  },

  async findTargetById(id: string): Promise<TargetRecord | null> {
    if (!isDatabaseConfigured()) {
      return memoryTargets.find((t) => t.id === id) ?? null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await TargetModel.findById(id).lean<TargetDocument | null>();
    return doc ? mapTargetDoc(doc) : null;
  },

  async createTarget(input: TargetCreateInput): Promise<TargetRecord> {
    const contacts = normalizeContacts(input.contacts);
    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const created: TargetRecord = {
        id: `tgt-${crypto.randomUUID().slice(0, 8)}`,
        company: input.company,
        website: input.website,
        linkedinUrl: input.linkedinUrl,
        careersUrl: input.careersUrl,
        rolesOfInterest: input.rolesOfInterest,
        techStack: input.techStack,
        priority: input.priority,
        status: input.status,
        notes: input.notes,
        contacts,
        rssFeeds: input.rssFeeds,
        lastNewsFetchedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      memoryTargets = [created, ...memoryTargets];
      return created;
    }

    await connectDB();
    const doc = await TargetModel.create({
      ...input,
      contacts,
    });
    return mapTargetDoc(doc);
  },

  async updateTarget(id: string, patch: TargetUpdateInput): Promise<TargetRecord | null> {
    const normalizedContacts = patch.contacts ? normalizeContacts(patch.contacts) : undefined;

    if (!isDatabaseConfigured()) {
      const idx = memoryTargets.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      const current = memoryTargets[idx];
      const next: TargetRecord = {
        ...current,
        ...patch,
        contacts: normalizedContacts ?? current.contacts,
        updatedAt: new Date().toISOString(),
      };
      memoryTargets[idx] = next;
      return next;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const updateDoc: Record<string, unknown> = { ...patch };
    if (normalizedContacts !== undefined) {
      updateDoc.contacts = normalizedContacts;
    }

    const updated = await TargetModel.findByIdAndUpdate(
      id,
      { $set: updateDoc },
      { new: true },
    ).lean<TargetDocument | null>();

    return updated ? mapTargetDoc(updated) : null;
  },

  async deleteTarget(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryTargets.length;
      memoryTargets = memoryTargets.filter((t) => t.id !== id);
      return memoryTargets.length < before;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await TargetModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  async touchNewsFetchedAt(id: string): Promise<void> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      memoryTargets = memoryTargets.map((t) =>
        t.id === id ? { ...t, lastNewsFetchedAt: now.toISOString(), updatedAt: now.toISOString() } : t,
      );
      return;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return;
    await connectDB();
    await TargetModel.findByIdAndUpdate(id, { $set: { lastNewsFetchedAt: now } });
  },
};
