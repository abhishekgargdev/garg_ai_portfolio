import crypto from 'node:crypto';
import mongoose, { type FilterQuery } from 'mongoose';
import type { ContactQueryStatusValue, QueryBulkActionValue } from '@/constants/contact';
import sampleQueriesJson from '@/data/samples/queries.sample.json';
import sampleTemplatesJson from '@/data/samples/reply-templates.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { extractTemplateVariables } from '@/lib/emails/render';
import { BlockedSenderModel } from '@/models/blocked-sender.model';
import {
  QueryModel,
  type QueryAttachmentSubdoc,
  type QueryDocument,
  type QueryReplySubdoc,
} from '@/models/query.model';
import {
  ReplyTemplateModel,
  type ReplyTemplateDocument,
} from '@/models/reply-template.model';
import type {
  QueriesListFilterInput,
  QueryAttachmentRecord,
  QueryFolderCounts,
  QueryPatchInput,
  QueryRecord,
  QueryReplyRecord,
  ReplyTemplateInput,
  ReplyTemplateRecord,
  ReplyTemplateUpdateInput,
} from '@/types/queries';

// Ephemeral in-memory fallback store used only when MONGODB_URI is not configured
let memoryQueries: QueryRecord[] = structuredClone(sampleQueriesJson as QueryRecord[]);
let memoryTemplates: ReplyTemplateRecord[] = structuredClone(
  sampleTemplatesJson as ReplyTemplateRecord[],
);
const memoryBlockedEmails = new Set<string>();

function mapAttachment(att: QueryAttachmentSubdoc): QueryAttachmentRecord {
  return {
    filename: att.filename,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    mode: att.mode,
    url: att.url,
  };
}

function mapReply(reply: QueryReplySubdoc): QueryReplyRecord {
  return {
    id: reply.id,
    subject: reply.subject,
    body: reply.body,
    cc: Array.isArray(reply.cc) ? reply.cc : [],
    bcc: Array.isArray(reply.bcc) ? reply.bcc : [],
    attachments: Array.isArray(reply.attachments) ? reply.attachments.map(mapAttachment) : [],
    scheduledFor:
      reply.scheduledFor instanceof Date
        ? reply.scheduledFor.toISOString()
        : reply.scheduledFor
          ? String(reply.scheduledFor)
          : null,
    sentAt:
      reply.sentAt instanceof Date
        ? reply.sentAt.toISOString()
        : reply.sentAt
          ? String(reply.sentAt)
          : null,
    messageId: reply.messageId ?? null,
    status: reply.status ?? 'sent',
    error: reply.error ?? null,
    createdAt:
      reply.createdAt instanceof Date
        ? reply.createdAt.toISOString()
        : String(reply.createdAt ?? new Date().toISOString()),
  };
}

function mapQueryDoc(doc: QueryDocument): QueryRecord {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone ?? '',
    subject: doc.subject,
    message: doc.message,
    status: doc.status === 'read' ? 'open' : doc.status,
    starred: Boolean(doc.starred),
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    notes: doc.notes ?? '',
    replies: Array.isArray(doc.replies) ? doc.replies.map(mapReply) : [],
    blocked: Boolean(doc.blocked),
    readAt:
      doc.readAt instanceof Date
        ? doc.readAt.toISOString()
        : doc.readAt
          ? String(doc.readAt)
          : null,
    source: doc.source ?? 'home',
    conversationId: doc.conversationId ?? null,
    spamScore: typeof doc.spamScore === 'number' ? doc.spamScore : 0,
    createdAt:
      doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt:
      doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

function mapTemplateDoc(doc: ReplyTemplateDocument): ReplyTemplateRecord {
  return {
    id: String(doc._id),
    name: doc.name,
    category: doc.category ?? 'General',
    subject: doc.subject,
    body: doc.body,
    variables: Array.isArray(doc.variables) ? doc.variables : [],
    createdAt:
      doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt:
      doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDateBoundary(raw: string | undefined, endOfDay: boolean): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    if (endOfDay) {
      parsed.setUTCHours(23, 59, 59, 999);
    } else {
      parsed.setUTCHours(0, 0, 0, 0);
    }
  }
  return parsed;
}

function buildMongoFilter(
  filters: Omit<QueriesListFilterInput, 'page' | 'limit'>,
): FilterQuery<QueryDocument> {
  const query: FilterQuery<QueryDocument> = {};

  if (filters.status) {
    query.status = filters.status === 'open' ? { $in: ['open', 'read'] } : filters.status;
  } else if (filters.bucket && filters.bucket !== 'all') {
    if (filters.bucket === 'starred') {
      query.starred = true;
    } else if (filters.bucket === 'open') {
      query.status = { $in: ['open', 'read'] };
    } else {
      query.status = filters.bucket;
    }
  }

  if (typeof filters.starred === 'boolean') {
    query.starred = filters.starred;
  }

  if (filters.subject) {
    query.subject = filters.subject;
  }

  const fromDate = parseDateBoundary(filters.dateFrom, false);
  const toDate = parseDateBoundary(filters.dateTo, true);
  if (fromDate || toDate) {
    query.createdAt = {
      ...(fromDate ? { $gte: fromDate } : {}),
      ...(toDate ? { $lte: toDate } : {}),
    };
  }

  if (filters.search && filters.search.trim().length > 0) {
    const pattern = new RegExp(escapeRegex(filters.search.trim()), 'i');
    query.$or = [
      { name: pattern },
      { email: pattern },
      { subject: pattern },
      { message: pattern },
      { tags: pattern },
    ];
  }

  return query;
}

function filterMemoryQueries(
  records: QueryRecord[],
  filters: Omit<QueriesListFilterInput, 'page' | 'limit'>,
): QueryRecord[] {
  const fromDate = parseDateBoundary(filters.dateFrom, false);
  const toDate = parseDateBoundary(filters.dateTo, true);
  const needle = filters.search?.trim().toLowerCase() ?? '';

  return records
    .filter((item) => {
      if (filters.status) {
        if (filters.status === 'open') {
          if (item.status !== 'open' && item.status !== 'read') return false;
        } else if (item.status !== filters.status) {
          return false;
        }
      } else if (filters.bucket && filters.bucket !== 'all') {
        if (filters.bucket === 'starred') {
          if (!item.starred) return false;
        } else if (filters.bucket === 'open') {
          if (item.status !== 'open' && item.status !== 'read') return false;
        } else if (item.status !== filters.bucket) {
          return false;
        }
      }

      if (typeof filters.starred === 'boolean' && item.starred !== filters.starred) {
        return false;
      }

      if (filters.subject && item.subject !== filters.subject) {
        return false;
      }

      const created = new Date(item.createdAt);
      if (fromDate && created < fromDate) return false;
      if (toDate && created > toDate) return false;

      if (needle) {
        const haystack = `${item.name} ${item.email} ${item.subject} ${item.message} ${item.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function computeMemoryCounts(records: QueryRecord[]): QueryFolderCounts {
  return records.reduce<QueryFolderCounts>(
    (acc, item) => {
      acc.all += 1;
      if (item.status === 'new') acc.new += 1;
      if (item.status === 'open' || item.status === 'read') acc.open += 1;
      if (item.status === 'replied') acc.replied += 1;
      if (item.status === 'spam') acc.spam += 1;
      if (item.status === 'archived') acc.archived += 1;
      if (item.starred) acc.starred += 1;
      return acc;
    },
    { all: 0, new: 0, open: 0, replied: 0, spam: 0, archived: 0, starred: 0 },
  );
}

export const queryRepository = {
  /**
   * Inserts a newly submitted contact inquiry into the ephemeral in-memory store when
   * MONGODB_URI is not configured so public form submissions appear immediately in /admin/queries.
   */
  recordEphemeralQuery(record: QueryRecord): QueryRecord {
    memoryQueries = [record, ...memoryQueries];
    return record;
  },

  /**
   * Computes folder counts across all queries for the email-client left sidebar.
   */
  async getCounts(): Promise<QueryFolderCounts> {
    if (!isDatabaseConfigured()) {
      return computeMemoryCounts(memoryQueries);
    }

    await connectDB();
    const [statusAgg, starredCount] = await Promise.all([
      QueryModel.aggregate<{ _id: ContactQueryStatusValue; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      QueryModel.countDocuments({ starred: true }),
    ]);

    const counts: QueryFolderCounts = {
      all: 0,
      new: 0,
      open: 0,
      replied: 0,
      spam: 0,
      archived: 0,
      starred: starredCount,
    };

    for (const row of statusAgg) {
      counts.all += row.count;
      if (row._id === 'new') counts.new += row.count;
      if (row._id === 'open' || row._id === 'read') counts.open += row.count;
      if (row._id === 'replied') counts.replied += row.count;
      if (row._id === 'spam') counts.spam += row.count;
      if (row._id === 'archived') counts.archived += row.count;
    }

    return counts;
  },

  /**
   * Lists paginated queries matching folder/search/date/subject filters alongside sidebar counts.
   */
  async list(
    filters: QueriesListFilterInput,
  ): Promise<{ items: QueryRecord[]; total: number; counts: QueryFolderCounts }> {
    if (!isDatabaseConfigured()) {
      const filtered = filterMemoryQueries(memoryQueries, filters);
      const start = (filters.page - 1) * filters.limit;
      return {
        items: filtered.slice(start, start + filters.limit),
        total: filtered.length,
        counts: computeMemoryCounts(memoryQueries),
      };
    }

    await connectDB();
    const mongoFilter = buildMongoFilter(filters);
    const skip = (filters.page - 1) * filters.limit;

    const [docs, total, counts] = await Promise.all([
      QueryModel.find(mongoFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(filters.limit)
        .lean<QueryDocument[]>(),
      QueryModel.countDocuments(mongoFilter),
      this.getCounts(),
    ]);

    return {
      items: docs.map(mapQueryDoc),
      total,
      counts,
    };
  },

  /**
   * Lists up to 2,000 matching queries for CSV export.
   */
  async listForExport(
    filters: Omit<QueriesListFilterInput, 'page' | 'limit'>,
  ): Promise<QueryRecord[]> {
    if (!isDatabaseConfigured()) {
      return filterMemoryQueries(memoryQueries, filters);
    }

    await connectDB();
    const mongoFilter = buildMongoFilter(filters);
    const docs = await QueryModel.find(mongoFilter)
      .sort({ createdAt: -1 })
      .limit(2000)
      .lean<QueryDocument[]>();

    return docs.map(mapQueryDoc);
  },

  async findById(id: string): Promise<QueryRecord | null> {
    if (!isDatabaseConfigured()) {
      return memoryQueries.find((item) => item.id === id) ?? null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await QueryModel.findById(id).lean<QueryDocument | null>();
    return doc ? mapQueryDoc(doc) : null;
  },

  async update(id: string, patch: QueryPatchInput): Promise<QueryRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryQueries.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      const current = memoryQueries[idx];
      const next: QueryRecord = {
        ...current,
        status: patch.status ?? current.status,
        starred: typeof patch.starred === 'boolean' ? patch.starred : current.starred,
        tags: patch.tags ?? current.tags,
        notes: typeof patch.notes === 'string' ? patch.notes : current.notes,
        blocked: typeof patch.blocked === 'boolean' ? patch.blocked : current.blocked,
        readAt: patch.markRead ? current.readAt ?? new Date().toISOString() : current.readAt,
        updatedAt: new Date().toISOString(),
      };
      memoryQueries[idx] = next;
      return next;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const updateFields: Record<string, unknown> = {};
    if (patch.status !== undefined) updateFields.status = patch.status;
    if (patch.starred !== undefined) updateFields.starred = patch.starred;
    if (patch.tags !== undefined) updateFields.tags = patch.tags;
    if (patch.notes !== undefined) updateFields.notes = patch.notes;
    if (patch.blocked !== undefined) updateFields.blocked = patch.blocked;
    if (patch.markRead) updateFields.readAt = new Date();

    const updated = await QueryModel.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true },
    ).lean<QueryDocument | null>();

    return updated ? mapQueryDoc(updated) : null;
  },

  async appendReply(
    id: string,
    reply: QueryReplyRecord,
    nextStatus?: ContactQueryStatusValue,
  ): Promise<QueryRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryQueries.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      const current = memoryQueries[idx];
      const next: QueryRecord = {
        ...current,
        status: nextStatus ?? current.status,
        readAt: current.readAt ?? new Date().toISOString(),
        replies: [...current.replies, reply],
        updatedAt: new Date().toISOString(),
      };
      memoryQueries[idx] = next;
      return next;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const subdoc: QueryReplySubdoc = {
      id: reply.id,
      subject: reply.subject,
      body: reply.body,
      cc: reply.cc,
      bcc: reply.bcc,
      attachments: reply.attachments,
      scheduledFor: reply.scheduledFor ? new Date(reply.scheduledFor) : null,
      sentAt: reply.sentAt ? new Date(reply.sentAt) : null,
      messageId: reply.messageId,
      status: reply.status,
      error: reply.error,
      createdAt: new Date(reply.createdAt),
    };

    const setPayload: Record<string, unknown> = { readAt: new Date() };
    if (nextStatus) setPayload.status = nextStatus;

    const updated = await QueryModel.findByIdAndUpdate(
      id,
      {
        $push: { replies: subdoc },
        $set: setPayload,
      },
      { new: true },
    ).lean<QueryDocument | null>();

    return updated ? mapQueryDoc(updated) : null;
  },

  async updateReply(
    id: string,
    replyId: string,
    patch: Partial<QueryReplyRecord>,
    nextStatus?: ContactQueryStatusValue,
  ): Promise<QueryRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryQueries.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      const current = memoryQueries[idx];
      const nextReplies = current.replies.map((rep) =>
        rep.id === replyId ? { ...rep, ...patch } : rep,
      );
      const next: QueryRecord = {
        ...current,
        status: nextStatus ?? current.status,
        replies: nextReplies,
        updatedAt: new Date().toISOString(),
      };
      memoryQueries[idx] = next;
      return next;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const setPayload: Record<string, unknown> = {};
    if (patch.status !== undefined) setPayload['replies.$.status'] = patch.status;
    if (patch.messageId !== undefined) setPayload['replies.$.messageId'] = patch.messageId;
    if (patch.sentAt !== undefined) {
      setPayload['replies.$.sentAt'] = patch.sentAt ? new Date(patch.sentAt) : null;
    }
    if (patch.error !== undefined) setPayload['replies.$.error'] = patch.error;
    if (nextStatus) setPayload.status = nextStatus;

    const updated = await QueryModel.findOneAndUpdate(
      { _id: id, 'replies.id': replyId },
      { $set: setPayload },
      { new: true },
    ).lean<QueryDocument | null>();

    return updated ? mapQueryDoc(updated) : null;
  },

  async deleteById(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryQueries.length;
      memoryQueries = memoryQueries.filter((item) => item.id !== id);
      return memoryQueries.length < before;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const res = await QueryModel.findByIdAndDelete(id);
    return Boolean(res);
  },

  async bulkAction(
    ids: string[],
    action: QueryBulkActionValue,
    actorEmail: string,
  ): Promise<{ affectedCount: number; blockedEmails: string[] }> {
    const blockedEmails: string[] = [];

    if (!isDatabaseConfigured()) {
      const idSet = new Set(ids);
      let affectedCount = 0;

      if (action === 'delete') {
        const before = memoryQueries.length;
        memoryQueries = memoryQueries.filter((item) => !idSet.has(item.id));
        affectedCount = before - memoryQueries.length;
        return { affectedCount, blockedEmails };
      }

      memoryQueries = memoryQueries.map((item) => {
        if (!idSet.has(item.id)) return item;
        affectedCount += 1;
        const updatedAt = new Date().toISOString();
        if (action === 'star') return { ...item, starred: true, updatedAt };
        if (action === 'unstar') return { ...item, starred: false, updatedAt };
        if (action === 'block') {
          memoryBlockedEmails.add(item.email.toLowerCase());
          blockedEmails.push(item.email.toLowerCase());
          return { ...item, blocked: true, status: 'spam', updatedAt };
        }
        return {
          ...item,
          status: action,
          readAt: action === 'open' ? item.readAt ?? updatedAt : item.readAt,
          updatedAt,
        };
      });

      return { affectedCount, blockedEmails };
    }

    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) return { affectedCount: 0, blockedEmails };

    await connectDB();

    if (action === 'delete') {
      const res = await QueryModel.deleteMany({ _id: { $in: validIds } });
      return { affectedCount: res.deletedCount ?? 0, blockedEmails };
    }

    if (action === 'block') {
      const docs = await QueryModel.find({ _id: { $in: validIds } })
        .select('email')
        .lean<Array<{ email: string }>>();
      const uniqueEmails = Array.from(new Set(docs.map((d) => d.email.toLowerCase())));
      for (const email of uniqueEmails) {
        await this.blockEmail(email, actorEmail, 'Bulk blocked from admin queries inbox');
        blockedEmails.push(email);
      }
      const res = await QueryModel.updateMany(
        { _id: { $in: validIds } },
        { $set: { blocked: true, status: 'spam' } },
      );
      return { affectedCount: res.modifiedCount ?? 0, blockedEmails };
    }

    let updateDoc: Record<string, unknown> = {};
    if (action === 'star') updateDoc = { starred: true };
    else if (action === 'unstar') updateDoc = { starred: false };
    else if (action === 'open') updateDoc = { status: 'open', readAt: new Date() };
    else updateDoc = { status: action };

    const res = await QueryModel.updateMany({ _id: { $in: validIds } }, { $set: updateDoc });
    return { affectedCount: res.modifiedCount ?? 0, blockedEmails };
  },

  async isEmailBlocked(email: string): Promise<boolean> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return false;
    if (!isDatabaseConfigured()) {
      return memoryBlockedEmails.has(normalized);
    }
    await connectDB();
    const exists = await BlockedSenderModel.exists({ email: normalized });
    return Boolean(exists);
  },

  async blockEmail(email: string, actorEmail: string, reason?: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;

    if (!isDatabaseConfigured()) {
      memoryBlockedEmails.add(normalized);
      memoryQueries = memoryQueries.map((item) =>
        item.email.toLowerCase() === normalized
          ? { ...item, blocked: true, status: 'spam', updatedAt: new Date().toISOString() }
          : item,
      );
      return;
    }

    await connectDB();
    await Promise.all([
      BlockedSenderModel.findOneAndUpdate(
        { email: normalized },
        {
          $set: {
            email: normalized,
            blockedBy: actorEmail.trim().toLowerCase(),
            reason: reason ?? 'Blocked from admin queries inbox',
          },
        },
        { upsert: true },
      ),
      QueryModel.updateMany(
        { email: normalized },
        { $set: { blocked: true, status: 'spam' } },
      ),
    ]);
  },

  async unblockEmail(email: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;

    if (!isDatabaseConfigured()) {
      memoryBlockedEmails.delete(normalized);
      memoryQueries = memoryQueries.map((item) =>
        item.email.toLowerCase() === normalized
          ? { ...item, blocked: false, updatedAt: new Date().toISOString() }
          : item,
      );
      return;
    }

    await connectDB();
    await Promise.all([
      BlockedSenderModel.deleteOne({ email: normalized }),
      QueryModel.updateMany({ email: normalized }, { $set: { blocked: false } }),
    ]);
  },

  async listTemplates(): Promise<ReplyTemplateRecord[]> {
    if (!isDatabaseConfigured()) {
      return [...memoryTemplates].sort((a, b) => a.name.localeCompare(b.name));
    }

    await connectDB();
    const docs = await ReplyTemplateModel.find({})
      .sort({ category: 1, name: 1 })
      .lean<ReplyTemplateDocument[]>();

    if (docs.length === 0) {
      // Seed defaults once if collection is completely empty so admin has ready-to-use templates
      const seedPayload = (sampleTemplatesJson as ReplyTemplateRecord[]).map((tpl) => ({
        name: tpl.name,
        category: tpl.category,
        subject: tpl.subject,
        body: tpl.body,
        variables: extractTemplateVariables(tpl.subject, tpl.body),
      }));
      const inserted = await ReplyTemplateModel.insertMany(seedPayload);
      return inserted.map(mapTemplateDoc);
    }

    return docs.map(mapTemplateDoc);
  },

  async createTemplate(input: ReplyTemplateInput): Promise<ReplyTemplateRecord> {
    const variables = extractTemplateVariables(input.subject, input.body);

    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const created: ReplyTemplateRecord = {
        id: `tpl-${crypto.randomUUID().slice(0, 8)}`,
        name: input.name,
        category: input.category,
        subject: input.subject,
        body: input.body,
        variables,
        createdAt: now,
        updatedAt: now,
      };
      memoryTemplates = [created, ...memoryTemplates];
      return created;
    }

    await connectDB();
    const doc = await ReplyTemplateModel.create({
      ...input,
      variables,
    });
    return mapTemplateDoc(doc);
  },

  async updateTemplate(
    id: string,
    input: ReplyTemplateUpdateInput,
  ): Promise<ReplyTemplateRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryTemplates.findIndex((tpl) => tpl.id === id);
      if (idx === -1) return null;
      const existing = memoryTemplates[idx];
      const nextSubject = input.subject ?? existing.subject;
      const nextBody = input.body ?? existing.body;
      const updated: ReplyTemplateRecord = {
        ...existing,
        name: input.name ?? existing.name,
        category: input.category ?? existing.category,
        subject: nextSubject,
        body: nextBody,
        variables: extractTemplateVariables(nextSubject, nextBody),
        updatedAt: new Date().toISOString(),
      };
      memoryTemplates[idx] = updated;
      return updated;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const existing = await ReplyTemplateModel.findById(id).lean<ReplyTemplateDocument | null>();
    if (!existing) return null;

    const nextSubject = input.subject ?? existing.subject;
    const nextBody = input.body ?? existing.body;
    const variables = extractTemplateVariables(nextSubject, nextBody);

    const updated = await ReplyTemplateModel.findByIdAndUpdate(
      id,
      { $set: { ...input, variables } },
      { new: true },
    ).lean<ReplyTemplateDocument | null>();

    return updated ? mapTemplateDoc(updated) : null;
  },

  async deleteTemplate(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryTemplates.length;
      memoryTemplates = memoryTemplates.filter((tpl) => tpl.id !== id);
      return memoryTemplates.length < before;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await ReplyTemplateModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  async listQueriesWithDueScheduledReplies(
    now: Date = new Date(),
    limit = 25,
  ): Promise<QueryRecord[]> {
    const nowMs = now.getTime();
    if (!isDatabaseConfigured()) {
      return memoryQueries
        .filter((q) =>
          q.replies.some(
            (rep) =>
              rep.status === 'scheduled' &&
              rep.scheduledFor !== null &&
              Date.parse(rep.scheduledFor) <= nowMs,
          ),
        )
        .slice(0, limit);
    }

    await connectDB();
    const docs = await QueryModel.find({
      replies: {
        $elemMatch: {
          status: 'scheduled',
          scheduledFor: { $ne: null, $lte: now },
        },
      },
    })
      .sort({ updatedAt: 1 })
      .limit(limit)
      .lean<QueryDocument[]>();

    return docs.map(mapQueryDoc);
  },
};
