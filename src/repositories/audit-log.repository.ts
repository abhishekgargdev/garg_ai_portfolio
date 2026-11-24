import crypto from 'node:crypto';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { AuditLogModel, type AuditLogDocument } from '@/models/audit-log.model';
import type { AuditLogAction } from '@/types/auth';
import type { AuditQueryInput } from '@/types/system';

export interface RecordAuditLogInput {
  action: AuditLogAction;
  outcome: 'success' | 'failure';
  actorEmail: string;
  entity?: string;
  entityId?: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ipHash: string;
  userAgent: string;
  rememberMe?: boolean;
  reason?: string;
}

export interface StoredAuditEntry {
  id: string;
  action: string;
  outcome: 'success' | 'failure';
  actorEmail: string;
  entity: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ipHash: string;
  userAgent: string;
  reason: string;
  createdAt: string;
}

const inMemoryAuditLogs: StoredAuditEntry[] = [
  {
    id: 'audit-seed-1',
    action: 'settings.update',
    outcome: 'success',
    actorEmail: 'abhishekgarg959@gmail.com',
    entity: 'settings',
    entityId: 'global',
    before: { maintenanceMode: false, sessionDurationDays: 7, themeDefault: 'dark' },
    after: { maintenanceMode: false, sessionDurationDays: 14, themeDefault: 'dark' },
    ipHash: '9f8e7d6c5b4a3210',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    reason: 'Updated admin session duration',
    createdAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
  },
  {
    id: 'audit-seed-2',
    action: 'ai.routing.update',
    outcome: 'success',
    actorEmail: 'abhishekgarg959@gmail.com',
    entity: 'ai_routing',
    entityId: 'learning',
    before: { providers: ['gemini', 'grok', 'nvidia'], temperature: 0.5 },
    after: { providers: ['gemini', 'nvidia', 'grok'], temperature: 0.45 },
    ipHash: '9f8e7d6c5b4a3210',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    reason: 'Prioritized NVIDIA fallback for learning coach',
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
];

function serializeDoc(doc: AuditLogDocument): StoredAuditEntry {
  return {
    id: String(doc._id),
    action: doc.action,
    outcome: doc.outcome,
    actorEmail: doc.actorEmail,
    entity: doc.entity ?? '',
    entityId: doc.entityId ?? '',
    before: (doc.before as Record<string, unknown> | null) ?? null,
    after: (doc.after as Record<string, unknown> | null) ?? null,
    ipHash: doc.ipHash,
    userAgent: doc.userAgent,
    reason: doc.reason,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

export const auditLogRepository = {
  async record(input: RecordAuditLogInput): Promise<void> {
    const payload = {
      action: input.action,
      outcome: input.outcome,
      actorEmail: input.actorEmail.trim().toLowerCase().slice(0, 160),
      entity: (input.entity ?? '').trim().slice(0, 80),
      entityId: (input.entityId ?? '').trim().slice(0, 120),
      before: input.before ?? null,
      after: input.after ?? null,
      ipHash: input.ipHash,
      userAgent: input.userAgent.trim().slice(0, 300),
      rememberMe: Boolean(input.rememberMe),
      reason: (input.reason ?? '').trim().slice(0, 200),
    };

    if (!isDatabaseConfigured()) {
      inMemoryAuditLogs.unshift({
        id: `audit-${crypto.randomBytes(6).toString('hex')}`,
        action: payload.action,
        outcome: payload.outcome,
        actorEmail: payload.actorEmail,
        entity: payload.entity,
        entityId: payload.entityId,
        before: payload.before,
        after: payload.after,
        ipHash: payload.ipHash,
        userAgent: payload.userAgent,
        reason: payload.reason,
        createdAt: new Date().toISOString(),
      });
      if (inMemoryAuditLogs.length > 250) {
        inMemoryAuditLogs.pop();
      }
      logger.info('AuditLog event (ephemeral mode)', { action: payload.action, entity: payload.entity });
      return;
    }

    try {
      await connectDB();
      await AuditLogModel.create(payload);
    } catch (err) {
      logger.warn('Failed to persist AuditLog entry', { action: payload.action, error: err });
    }
  },

  async listFiltered(query: AuditQueryInput): Promise<{
    items: StoredAuditEntry[];
    total: number;
    availableActions: string[];
    availableEntities: string[];
  }> {
    const page = Math.max(1, query.page);
    const limit = Math.min(100, Math.max(5, query.limit));
    const skip = (page - 1) * limit;

    if (!isDatabaseConfigured()) {
      const filtered = inMemoryAuditLogs.filter((entry) => {
        if (query.action && entry.action !== query.action) return false;
        if (query.outcome !== 'all' && entry.outcome !== query.outcome) return false;
        if (query.entity && entry.entity !== query.entity) return false;
        if (query.from && Date.parse(entry.createdAt) < Date.parse(query.from)) return false;
        if (query.to && Date.parse(entry.createdAt) > Date.parse(query.to) + 86_400_000) return false;
        if (query.search) {
          const needle = query.search.toLowerCase();
          const haystack = `${entry.action} ${entry.actorEmail} ${entry.entity} ${entry.reason} ${entry.ipHash}`.toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      });

      const availableActions = Array.from(new Set(inMemoryAuditLogs.map((e) => e.action))).sort();
      const availableEntities = Array.from(
        new Set(inMemoryAuditLogs.map((e) => e.entity).filter(Boolean)),
      ).sort();

      return {
        items: filtered.slice(skip, skip + limit),
        total: filtered.length,
        availableActions,
        availableEntities,
      };
    }

    await connectDB();
    const filter: Record<string, unknown> = {};
    if (query.action) filter.action = query.action;
    if (query.outcome !== 'all') filter.outcome = query.outcome;
    if (query.entity) filter.entity = query.entity;
    if (query.from || query.to) {
      const createdRange: Record<string, Date> = {};
      if (query.from && !Number.isNaN(Date.parse(query.from))) {
        createdRange.$gte = new Date(query.from);
      }
      if (query.to && !Number.isNaN(Date.parse(query.to))) {
        const end = new Date(query.to);
        end.setUTCHours(23, 59, 59, 999);
        createdRange.$lte = end;
      }
      if (Object.keys(createdRange).length > 0) {
        filter.createdAt = createdRange;
      }
    }
    if (query.search) {
      const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { actorEmail: regex },
        { action: regex },
        { entity: regex },
        { reason: regex },
        { ipHash: regex },
      ];
    }

    const [docs, total, availableActions, availableEntities] = await Promise.all([
      AuditLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean<AuditLogDocument[]>(),
      AuditLogModel.countDocuments(filter),
      AuditLogModel.distinct('action'),
      AuditLogModel.distinct('entity'),
    ]);

    return {
      items: docs.map(serializeDoc),
      total,
      availableActions: (availableActions as string[]).filter(Boolean).sort(),
      availableEntities: (availableEntities as string[]).filter(Boolean).sort(),
    };
  },
};
