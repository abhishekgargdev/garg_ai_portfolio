import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  CRON_HISTORY_LIMIT,
  type ConnectedAccountProvider,
  type ConnectedAccountStatus,
} from '@/constants/connections';
import type { CronJobStatus } from '@/constants/dashboard';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import {
  ConnectedAccountModel,
  type ConnectedAccountDocument,
} from '@/models/connected-account.model';
import { CronRunModel, type CronRunDocument } from '@/models/cron-run.model';
import type {
  ConnectedAccountDto,
  CronRunHistoryItem,
  CronTaskResult,
} from '@/types/connections';

/**
 * Internal-only representation containing AES-256-GCM encrypted token strings.
 * Must NEVER be returned directly from API route handlers or serialized into logs.
 */
export interface ConnectedAccountWithSecrets {
  id: string;
  provider: ConnectedAccountProvider;
  externalId: string;
  email: string;
  name: string;
  avatar: string;
  scopes: string[];
  accessTokenEnc: string;
  refreshTokenEnc: string | null;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  status: ConnectedAccountStatus;
  lastRefreshAt: string | null;
  lastUsedAt: string | null;
  lastHealthCheckAt: string | null;
  lastError: string | null;
  refreshFailureCount: number;
  tokenVersion: number;
  alertByEmail: boolean;
  lastReminderLevelSent: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertConnectedAccountInput {
  provider: ConnectedAccountProvider;
  externalId: string;
  email: string;
  name: string;
  avatar: string;
  scopes: string[];
  accessTokenEnc: string;
  refreshTokenEnc?: string | null;
  preserveExistingRefreshToken?: boolean;
  accessTokenExpiresAt: Date | null;
  refreshTokenExpiresAt?: Date | null;
  tokenVersion: number;
  status?: ConnectedAccountStatus;
  alertByEmail?: boolean;
}

export interface UpdateConnectedAccountPatch {
  email?: string;
  name?: string;
  avatar?: string;
  scopes?: string[];
  accessTokenEnc?: string;
  refreshTokenEnc?: string | null;
  accessTokenExpiresAt?: Date | null;
  refreshTokenExpiresAt?: Date | null;
  status?: ConnectedAccountStatus;
  lastRefreshAt?: Date | null;
  lastUsedAt?: Date | null;
  lastHealthCheckAt?: Date | null;
  lastError?: string | null;
  refreshFailureCount?: number;
  tokenVersion?: number;
  alertByEmail?: boolean;
  lastReminderLevelSent?: number | null;
}

export interface CreateCronRunLogInput {
  jobName: string;
  status: CronJobStatus;
  ranAt: Date;
  durationMs: number;
  summary: string;
  tasks: CronTaskResult[];
  errorCount: number;
  lastError: string | null;
}

let memoryAccounts: ConnectedAccountWithSecrets[] = [];
let memoryCronRuns: CronRunHistoryItem[] = [];

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) || val.getTime() === 0 ? null : val.toISOString();
  }
  const ts = Date.parse(String(val));
  return Number.isNaN(ts) || ts === 0 ? null : new Date(ts).toISOString();
}

function computeDaysUntilExpiry(expiresAtIso: string | null): number | null {
  if (!expiresAtIso) return null;
  const ms = Date.parse(expiresAtIso);
  if (Number.isNaN(ms)) return null;
  const diffMs = ms - Date.now();
  return Math.ceil(diffMs / 86_400_000);
}

/**
 * Strips encrypted token ciphertexts before returning account records to callers/UI.
 */
export function toConnectedAccountDto(record: ConnectedAccountWithSecrets): ConnectedAccountDto {
  return {
    id: record.id,
    provider: record.provider,
    externalId: record.externalId,
    email: record.email,
    name: record.name,
    avatar: record.avatar,
    scopes: [...record.scopes],
    hasRefreshToken: Boolean(record.refreshTokenEnc),
    accessTokenExpiresAt: record.accessTokenExpiresAt,
    refreshTokenExpiresAt: record.refreshTokenExpiresAt,
    daysUntilExpiry: computeDaysUntilExpiry(record.accessTokenExpiresAt),
    status: record.status,
    lastRefreshAt: record.lastRefreshAt,
    lastUsedAt: record.lastUsedAt,
    lastHealthCheckAt: record.lastHealthCheckAt,
    lastError: record.lastError,
    refreshFailureCount: record.refreshFailureCount,
    tokenVersion: record.tokenVersion,
    alertByEmail: record.alertByEmail,
    lastReminderLevelSent: record.lastReminderLevelSent,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapDoc(doc: ConnectedAccountDocument): ConnectedAccountWithSecrets {
  return {
    id: String(doc._id),
    provider: doc.provider,
    externalId: doc.externalId,
    email: doc.email ?? '',
    name: doc.name ?? '',
    avatar: doc.avatar ?? '',
    scopes: Array.isArray(doc.scopes) ? doc.scopes : [],
    accessTokenEnc: doc.accessTokenEnc,
    refreshTokenEnc: doc.refreshTokenEnc ?? null,
    accessTokenExpiresAt: toIsoOrNull(doc.accessTokenExpiresAt),
    refreshTokenExpiresAt: toIsoOrNull(doc.refreshTokenExpiresAt),
    status: doc.status ?? 'active',
    lastRefreshAt: toIsoOrNull(doc.lastRefreshAt),
    lastUsedAt: toIsoOrNull(doc.lastUsedAt),
    lastHealthCheckAt: toIsoOrNull(doc.lastHealthCheckAt),
    lastError: doc.lastError ?? null,
    refreshFailureCount: typeof doc.refreshFailureCount === 'number' ? doc.refreshFailureCount : 0,
    tokenVersion: typeof doc.tokenVersion === 'number' ? doc.tokenVersion : 1,
    alertByEmail: typeof doc.alertByEmail === 'boolean' ? doc.alertByEmail : true,
    lastReminderLevelSent:
      typeof doc.lastReminderLevelSent === 'number' ? doc.lastReminderLevelSent : null,
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

function mapCronDoc(doc: CronRunDocument): CronRunHistoryItem {
  const tasks: CronTaskResult[] = Array.isArray(doc.tasks) ? doc.tasks : [];
  const fallbackSummary =
    doc.summary ||
    (tasks.length > 0
      ? tasks.map((t) => `${t.name}: ${t.summary}`).join(' | ')
      : doc.lastError || `Completed ${doc.jobName}`);
  return {
    id: String(doc._id),
    jobName: doc.jobName,
    status: doc.status,
    ranAt: toIsoOrNull(doc.ranAt) ?? toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    durationMs: typeof doc.durationMs === 'number' ? doc.durationMs : 0,
    summary: fallbackSummary,
    errorCount: typeof doc.errorCount === 'number' ? doc.errorCount : 0,
    lastError: doc.lastError ?? null,
    tasks,
  };
}

export const connectedAccountRepository = {
  /**
   * Test-only helper to clear the in-memory store between unit tests.
   */
  __resetMemoryStoreForTests(): void {
    memoryAccounts = [];
    memoryCronRuns = [];
  },

  async listAllWithSecrets(): Promise<ConnectedAccountWithSecrets[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryAccounts);
    }
    await connectDB();
    const docs = await ConnectedAccountModel.find()
      .sort({ provider: 1, createdAt: 1 })
      .lean<ConnectedAccountDocument[]>();
    return docs.map(mapDoc);
  },

  async listAll(): Promise<ConnectedAccountDto[]> {
    const records = await this.listAllWithSecrets();
    return records.map(toConnectedAccountDto);
  },

  async findByIdWithSecrets(id: string): Promise<ConnectedAccountWithSecrets | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryAccounts.find((a) => a.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ConnectedAccountModel.findById(id).lean<ConnectedAccountDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async findByProviderAndExternalId(
    provider: ConnectedAccountProvider,
    externalId: string,
  ): Promise<ConnectedAccountWithSecrets | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryAccounts.find(
        (a) => a.provider === provider && a.externalId === externalId,
      );
      return found ? structuredClone(found) : null;
    }
    await connectDB();
    const doc = await ConnectedAccountModel.findOne({
      provider,
      externalId,
    }).lean<ConnectedAccountDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async findByProviderAndEmail(
    provider: ConnectedAccountProvider,
    email: string,
  ): Promise<ConnectedAccountWithSecrets | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    if (!isDatabaseConfigured()) {
      const found = memoryAccounts.find(
        (a) => a.provider === provider && a.email.toLowerCase() === normalized,
      );
      return found ? structuredClone(found) : null;
    }
    await connectDB();
    const doc = await ConnectedAccountModel.findOne({
      provider,
      email: normalized,
    }).lean<ConnectedAccountDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async findPrimaryByProvider(
    provider: ConnectedAccountProvider,
  ): Promise<ConnectedAccountWithSecrets | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryAccounts.find((a) => a.provider === provider);
      return found ? structuredClone(found) : null;
    }
    await connectDB();
    const doc = await ConnectedAccountModel.findOne({ provider })
      .sort({ updatedAt: -1 })
      .lean<ConnectedAccountDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async upsertAccount(input: UpsertConnectedAccountInput): Promise<ConnectedAccountWithSecrets> {
    const now = new Date();
    const email = input.email.trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      const idx = memoryAccounts.findIndex(
        (a) => a.provider === input.provider && a.externalId === input.externalId,
      );
      if (idx >= 0) {
        const existing = memoryAccounts[idx];
        const nextRefreshEnc =
          input.refreshTokenEnc !== undefined && input.refreshTokenEnc !== null
            ? input.refreshTokenEnc
            : input.preserveExistingRefreshToken
              ? existing.refreshTokenEnc
              : null;
        const nextRefreshExp =
          input.refreshTokenExpiresAt !== undefined
            ? toIsoOrNull(input.refreshTokenExpiresAt)
            : input.preserveExistingRefreshToken
              ? existing.refreshTokenExpiresAt
              : null;

        const updated: ConnectedAccountWithSecrets = {
          ...existing,
          email: email || existing.email,
          name: input.name || existing.name,
          avatar: input.avatar || existing.avatar,
          scopes: input.scopes.length > 0 ? input.scopes : existing.scopes,
          accessTokenEnc: input.accessTokenEnc,
          refreshTokenEnc: nextRefreshEnc,
          accessTokenExpiresAt: toIsoOrNull(input.accessTokenExpiresAt),
          refreshTokenExpiresAt: nextRefreshExp,
          status: input.status ?? 'active',
          lastRefreshAt: now.toISOString(),
          lastError: null,
          refreshFailureCount: 0,
          tokenVersion: input.tokenVersion,
          alertByEmail: input.alertByEmail ?? existing.alertByEmail,
          lastReminderLevelSent: null,
          updatedAt: now.toISOString(),
        };
        memoryAccounts[idx] = updated;
        return structuredClone(updated);
      }

      const created: ConnectedAccountWithSecrets = {
        id: `conn-${crypto.randomUUID().slice(0, 12)}`,
        provider: input.provider,
        externalId: input.externalId,
        email,
        name: input.name || email || input.externalId,
        avatar: input.avatar || '',
        scopes: input.scopes,
        accessTokenEnc: input.accessTokenEnc,
        refreshTokenEnc: input.refreshTokenEnc ?? null,
        accessTokenExpiresAt: toIsoOrNull(input.accessTokenExpiresAt),
        refreshTokenExpiresAt: toIsoOrNull(input.refreshTokenExpiresAt),
        status: input.status ?? 'active',
        lastRefreshAt: now.toISOString(),
        lastUsedAt: null,
        lastHealthCheckAt: now.toISOString(),
        lastError: null,
        refreshFailureCount: 0,
        tokenVersion: input.tokenVersion,
        alertByEmail: input.alertByEmail ?? true,
        lastReminderLevelSent: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      memoryAccounts.push(created);
      return structuredClone(created);
    }

    await connectDB();
    const existing = await ConnectedAccountModel.findOne({
      provider: input.provider,
      externalId: input.externalId,
    }).lean<ConnectedAccountDocument | null>();

    const setFields: Record<string, unknown> = {
      email: email || existing?.email || '',
      name: input.name || existing?.name || email || input.externalId,
      avatar: input.avatar || existing?.avatar || '',
      scopes: input.scopes.length > 0 ? input.scopes : existing?.scopes ?? [],
      accessTokenEnc: input.accessTokenEnc,
      accessTokenExpiresAt: input.accessTokenExpiresAt,
      status: input.status ?? 'active',
      lastRefreshAt: now,
      lastError: null,
      refreshFailureCount: 0,
      tokenVersion: input.tokenVersion,
      lastReminderLevelSent: null,
    };

    if (input.refreshTokenEnc) {
      setFields.refreshTokenEnc = input.refreshTokenEnc;
    } else if (!input.preserveExistingRefreshToken) {
      setFields.refreshTokenEnc = null;
    }

    if (input.refreshTokenExpiresAt !== undefined) {
      setFields.refreshTokenExpiresAt = input.refreshTokenExpiresAt;
    } else if (!input.preserveExistingRefreshToken) {
      setFields.refreshTokenExpiresAt = null;
    }

    if (typeof input.alertByEmail === 'boolean') {
      setFields.alertByEmail = input.alertByEmail;
    }

    const doc = await ConnectedAccountModel.findOneAndUpdate(
      { provider: input.provider, externalId: input.externalId },
      {
        $set: setFields,
        $setOnInsert: {
          provider: input.provider,
          externalId: input.externalId,
          lastHealthCheckAt: now,
          ...(typeof input.alertByEmail === 'boolean' ? {} : { alertByEmail: true }),
        },
      },
      { upsert: true, new: true },
    ).lean<ConnectedAccountDocument>();

    return mapDoc(doc);
  },

  async updateById(
    id: string,
    patch: UpdateConnectedAccountPatch,
  ): Promise<ConnectedAccountWithSecrets | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryAccounts.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      const cur = memoryAccounts[idx];
      const next: ConnectedAccountWithSecrets = {
        ...cur,
        ...(patch.email !== undefined ? { email: patch.email } : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.avatar !== undefined ? { avatar: patch.avatar } : {}),
        ...(patch.scopes !== undefined ? { scopes: patch.scopes } : {}),
        ...(patch.accessTokenEnc !== undefined ? { accessTokenEnc: patch.accessTokenEnc } : {}),
        ...(patch.refreshTokenEnc !== undefined ? { refreshTokenEnc: patch.refreshTokenEnc } : {}),
        ...(patch.accessTokenExpiresAt !== undefined
          ? { accessTokenExpiresAt: toIsoOrNull(patch.accessTokenExpiresAt) }
          : {}),
        ...(patch.refreshTokenExpiresAt !== undefined
          ? { refreshTokenExpiresAt: toIsoOrNull(patch.refreshTokenExpiresAt) }
          : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.lastRefreshAt !== undefined
          ? { lastRefreshAt: toIsoOrNull(patch.lastRefreshAt) }
          : {}),
        ...(patch.lastUsedAt !== undefined ? { lastUsedAt: toIsoOrNull(patch.lastUsedAt) } : {}),
        ...(patch.lastHealthCheckAt !== undefined
          ? { lastHealthCheckAt: toIsoOrNull(patch.lastHealthCheckAt) }
          : {}),
        ...(patch.lastError !== undefined ? { lastError: patch.lastError } : {}),
        ...(patch.refreshFailureCount !== undefined
          ? { refreshFailureCount: patch.refreshFailureCount }
          : {}),
        ...(patch.tokenVersion !== undefined ? { tokenVersion: patch.tokenVersion } : {}),
        ...(patch.alertByEmail !== undefined ? { alertByEmail: patch.alertByEmail } : {}),
        ...(patch.lastReminderLevelSent !== undefined
          ? { lastReminderLevelSent: patch.lastReminderLevelSent }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      memoryAccounts[idx] = next;
      return structuredClone(next);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const setObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(patch)) {
      if (val !== undefined) {
        setObj[key] = val;
      }
    }

    const doc = await ConnectedAccountModel.findByIdAndUpdate(
      id,
      { $set: setObj },
      { new: true },
    ).lean<ConnectedAccountDocument | null>();

    return doc ? mapDoc(doc) : null;
  },

  async deleteById(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryAccounts.length;
      memoryAccounts = memoryAccounts.filter((a) => a.id !== id);
      return memoryAccounts.length < before;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await ConnectedAccountModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  async recordCronRun(input: CreateCronRunLogInput): Promise<CronRunHistoryItem> {
    if (!isDatabaseConfigured()) {
      const created: CronRunHistoryItem = {
        id: `cron-${crypto.randomUUID().slice(0, 10)}`,
        jobName: input.jobName,
        status: input.status,
        ranAt: input.ranAt.toISOString(),
        durationMs: input.durationMs,
        summary: input.summary,
        errorCount: input.errorCount,
        lastError: input.lastError,
        tasks: input.tasks,
      };
      memoryCronRuns = [created, ...memoryCronRuns].slice(0, CRON_HISTORY_LIMIT * 2);
      return structuredClone(created);
    }

    await connectDB();
    const doc = await CronRunModel.create({
      jobName: input.jobName,
      status: input.status,
      ranAt: input.ranAt,
      durationMs: input.durationMs,
      summary: input.summary.slice(0, 480),
      tasks: input.tasks,
      errorCount: input.errorCount,
      lastError: input.lastError ? input.lastError.slice(0, 380) : null,
    });
    return mapCronDoc(doc.toObject());
  },

  async listRecentCronRuns(limit = CRON_HISTORY_LIMIT): Promise<CronRunHistoryItem[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryCronRuns.slice(0, limit));
    }
    await connectDB();
    const docs = await CronRunModel.find()
      .sort({ ranAt: -1, createdAt: -1 })
      .limit(limit)
      .lean<CronRunDocument[]>();
    return docs.map(mapCronDoc);
  },
};
