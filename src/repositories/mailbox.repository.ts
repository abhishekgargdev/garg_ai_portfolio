import mongoose, { type FilterQuery } from 'mongoose';
import {
  GMAIL_PERMANENT_DELETE_SCOPE,
  MAILBOX_COLOR_TAGS,
  type MailboxAccountStatus,
  type MailboxColorTagId,
} from '@/constants/mailboxes';
import sampleMailboxesJson from '@/data/samples/mailboxes.sample.json';
import { encryptSecret } from '@/lib/crypto';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { describeCleanupRule } from '@/lib/mailboxes/rules';
import {
  DEFAULT_MAILBOX_AUTOMATION_SETTINGS,
  mailboxAutomationSettingsSchema,
} from '@/lib/validators/mailboxes';
import {
  CleanupRuleModel,
  type CleanupRuleDocument,
} from '@/models/cleanup-rule.model';
import {
  CleanupRunModel,
  type CleanupRunDocument,
} from '@/models/cleanup-run.model';
import {
  MailboxAccountModel,
  type MailboxAccountDocument,
} from '@/models/mailbox-account.model';
import { SettingsModel } from '@/models/settings.model';
import type {
  CleanupRuleCreateInput,
  CleanupRulePatchInput,
  CleanupRuleRecord,
  CleanupRunFilterInput,
  CleanupRunRecord,
  MailboxAccountPatchInput,
  MailboxAccountRecord,
  MailboxAutomationSettings,
  MailboxAutomationSettingsPatchInput,
  MailboxConnectInput,
} from '@/types/mailboxes';

export interface MailboxAccountWithSecret extends MailboxAccountRecord {
  connectedAccountId: string | null;
  encryptedRefreshToken: string;
}

export interface CreateCleanupRunInput {
  accountId: string;
  accountEmail: string;
  ruleId: string;
  ruleName: string;
  action: 'trash' | 'delete';
  matched: number;
  trashed: number;
  deleted: number;
  errors: string[];
  dryRun: boolean;
  forcedFirstRunDryRun: boolean;
  trashedMessageIds: string[];
  undoAvailableUntil: string | null;
  startedAt: string;
  durationMs: number;
}

let memoryAccounts: MailboxAccountWithSecret[] = [];
let memoryRules: CleanupRuleRecord[] = (
  sampleMailboxesJson.sampleRules as CleanupRuleCreateInput[]
).map((rule, idx) => {
  const nowIso = new Date().toISOString();
  const base: CleanupRuleRecord = {
    id: `rule-sample-${idx + 1}`,
    name: rule.name,
    accountIds: rule.accountIds,
    allAccounts: rule.allAccounts,
    enabled: rule.enabled,
    conditions: rule.conditions,
    action: rule.action,
    maxPerRun: rule.maxPerRun,
    dryRun: rule.dryRun,
    firstRunCompleted: false,
    plainSummary: '',
    lastRunAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  base.plainSummary = describeCleanupRule(base);
  return base;
});
const memoryRuns: CleanupRunRecord[] = [];
let memorySettings: MailboxAutomationSettings = structuredClone(
  DEFAULT_MAILBOX_AUTOMATION_SETTINGS,
);

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  const ts = Date.parse(String(val));
  return Number.isNaN(ts) ? null : new Date(ts).toISOString();
}

function mapAccountDoc(doc: MailboxAccountDocument): MailboxAccountWithSecret {
  return {
    id: String(doc._id),
    provider: doc.provider,
    email: doc.email,
    displayName: doc.displayName || doc.email.split('@')[0] || 'Mailbox',
    avatarUrl: doc.avatarUrl || '',
    colorTag: doc.colorTag || 'teal',
    status: doc.status || 'connected',
    statusReason: doc.statusReason ?? null,
    scopes: Array.isArray(doc.scopes) ? doc.scopes : [],
    permanentDeleteGranted: Boolean(doc.permanentDeleteGranted),
    hasOfflineRefreshToken: Boolean(doc.encryptedRefreshToken || doc.connectedAccountId),
    connectedAccountId: doc.connectedAccountId ?? null,
    encryptedRefreshToken: doc.encryptedRefreshToken || '',
    messagesTotal: doc.messagesTotal ?? 0,
    threadsTotal: doc.threadsTotal ?? 0,
    lastSyncAt: toIsoOrNull(doc.lastSyncAt),
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

function stripAccountSecret(account: MailboxAccountWithSecret): MailboxAccountRecord {
  const { encryptedRefreshToken: _secret, connectedAccountId: _connId, ...safe } = account;
  void _secret;
  void _connId;
  return safe;
}

function mapRuleDoc(doc: CleanupRuleDocument): CleanupRuleRecord {
  const record: CleanupRuleRecord = {
    id: String(doc._id),
    name: doc.name,
    accountIds: Array.isArray(doc.accountIds) ? doc.accountIds : [],
    allAccounts: Boolean(doc.allAccounts),
    enabled: Boolean(doc.enabled),
    conditions: doc.conditions,
    action: doc.action,
    maxPerRun: doc.maxPerRun,
    dryRun: Boolean(doc.dryRun),
    firstRunCompleted: Boolean(doc.firstRunCompleted),
    plainSummary: '',
    lastRunAt: toIsoOrNull(doc.lastRunAt),
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
  record.plainSummary = describeCleanupRule(record);
  return record;
}

function mapRunDoc(doc: CleanupRunDocument): CleanupRunRecord {
  return {
    id: String(doc._id),
    accountId: doc.accountId,
    accountEmail: doc.accountEmail,
    ruleId: doc.ruleId,
    ruleName: doc.ruleName,
    action: doc.action,
    matched: doc.matched,
    trashed: doc.trashed,
    deleted: doc.deleted,
    errors: Array.isArray(doc.errors) ? doc.errors : [],
    dryRun: Boolean(doc.dryRun),
    forcedFirstRunDryRun: Boolean(doc.forcedFirstRunDryRun),
    trashedMessageIds: Array.isArray(doc.trashedMessageIds) ? doc.trashedMessageIds : [],
    undoAvailableUntil: toIsoOrNull(doc.undoAvailableUntil),
    undoneAt: toIsoOrNull(doc.undoneAt),
    startedAt: toIsoOrNull(doc.startedAt) ?? new Date().toISOString(),
    durationMs: doc.durationMs ?? 0,
  };
}

function pickNextColorTag(existingCount: number): MailboxColorTagId {
  return MAILBOX_COLOR_TAGS[existingCount % MAILBOX_COLOR_TAGS.length].id;
}

export const mailboxRepository = {
  async listAccounts(): Promise<MailboxAccountRecord[]> {
    const withSecrets = await this.listAccountsWithSecrets();
    return withSecrets.map(stripAccountSecret);
  },

  async listAccountsWithSecrets(): Promise<MailboxAccountWithSecret[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryAccounts);
    }
    await connectDB();
    const docs = await MailboxAccountModel.find()
      .sort({ createdAt: 1 })
      .lean<MailboxAccountDocument[]>();
    return docs.map(mapAccountDoc);
  },

  async findAccountWithSecretById(id: string): Promise<MailboxAccountWithSecret | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryAccounts.find((a) => a.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await MailboxAccountModel.findById(id).lean<MailboxAccountDocument | null>();
    return doc ? mapAccountDoc(doc) : null;
  },

  async upsertConnectedAccount(
    input: MailboxConnectInput & {
      messagesTotal?: number;
      threadsTotal?: number;
      connectedAccountId?: string | null;
    },
  ): Promise<MailboxAccountRecord> {
    const email = input.email.trim().toLowerCase();
    const permanentDeleteGranted =
      Boolean(input.permanentDeleteOptIn) &&
      input.scopes.includes(GMAIL_PERMANENT_DELETE_SCOPE);
    const encryptedRefreshToken = input.refreshToken
      ? encryptSecret(input.refreshToken)
      : undefined;
    const now = new Date();

    if (!isDatabaseConfigured()) {
      const existingIdx = memoryAccounts.findIndex((a) => a.email === email);
      if (existingIdx >= 0) {
        const existing = memoryAccounts[existingIdx];
        const nextConnectedAccountId =
          input.connectedAccountId !== undefined
            ? input.connectedAccountId
            : existing.connectedAccountId;
        const next: MailboxAccountWithSecret = {
          ...existing,
          displayName: input.displayName || existing.displayName,
          avatarUrl: input.avatarUrl || existing.avatarUrl,
          colorTag: input.colorTag ?? existing.colorTag,
          status: 'connected',
          statusReason: null,
          scopes: input.scopes,
          permanentDeleteGranted,
          connectedAccountId: nextConnectedAccountId,
          encryptedRefreshToken: encryptedRefreshToken ?? existing.encryptedRefreshToken,
          hasOfflineRefreshToken: Boolean(
            encryptedRefreshToken ?? existing.encryptedRefreshToken ?? nextConnectedAccountId,
          ),
          messagesTotal: input.messagesTotal ?? existing.messagesTotal,
          threadsTotal: input.threadsTotal ?? existing.threadsTotal,
          lastSyncAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        memoryAccounts[existingIdx] = next;
        return stripAccountSecret(structuredClone(next));
      }

      const created: MailboxAccountWithSecret = {
        id: `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        provider: input.provider,
        email,
        displayName: input.displayName || email.split('@')[0] || 'Mailbox',
        avatarUrl: input.avatarUrl || '',
        colorTag: input.colorTag ?? pickNextColorTag(memoryAccounts.length),
        status: 'connected',
        statusReason: null,
        scopes: input.scopes,
        permanentDeleteGranted,
        connectedAccountId: input.connectedAccountId ?? null,
        encryptedRefreshToken: encryptedRefreshToken ?? '',
        hasOfflineRefreshToken: Boolean(encryptedRefreshToken || input.connectedAccountId),
        messagesTotal: input.messagesTotal ?? 0,
        threadsTotal: input.threadsTotal ?? 0,
        lastSyncAt: now.toISOString(),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      memoryAccounts.push(created);
      return stripAccountSecret(structuredClone(created));
    }

    await connectDB();
    const existing = await MailboxAccountModel.findOne({ email }).lean<MailboxAccountDocument | null>();
    const totalAccounts = existing ? 0 : await MailboxAccountModel.countDocuments();

    const updateSet: Record<string, unknown> = {
      provider: input.provider,
      email,
      displayName: input.displayName || existing?.displayName || email.split('@')[0],
      avatarUrl: input.avatarUrl || existing?.avatarUrl || '',
      colorTag: input.colorTag ?? existing?.colorTag ?? pickNextColorTag(totalAccounts),
      status: 'connected',
      statusReason: null,
      scopes: input.scopes,
      permanentDeleteGranted,
      lastSyncAt: now,
    };
    if (typeof input.messagesTotal === 'number') updateSet.messagesTotal = input.messagesTotal;
    if (typeof input.threadsTotal === 'number') updateSet.threadsTotal = input.threadsTotal;
    if (input.connectedAccountId !== undefined) {
      updateSet.connectedAccountId = input.connectedAccountId;
    }
    if (encryptedRefreshToken) updateSet.encryptedRefreshToken = encryptedRefreshToken;

    const doc = await MailboxAccountModel.findOneAndUpdate(
      { email },
      { $set: updateSet },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean<MailboxAccountDocument>();

    return stripAccountSecret(mapAccountDoc(doc));
  },

  async updateAccountStatus(
    id: string,
    status: MailboxAccountStatus,
    statusReason: string | null,
    stats?: { messagesTotal?: number; threadsTotal?: number; lastSyncAt?: Date },
  ): Promise<MailboxAccountRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryAccounts.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      const next: MailboxAccountWithSecret = {
        ...memoryAccounts[idx],
        status,
        statusReason,
        ...(typeof stats?.messagesTotal === 'number'
          ? { messagesTotal: stats.messagesTotal }
          : {}),
        ...(typeof stats?.threadsTotal === 'number'
          ? { threadsTotal: stats.threadsTotal }
          : {}),
        ...(stats?.lastSyncAt ? { lastSyncAt: stats.lastSyncAt.toISOString() } : {}),
        updatedAt: new Date().toISOString(),
      };
      memoryAccounts[idx] = next;
      return stripAccountSecret(structuredClone(next));
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const setObj: Record<string, unknown> = { status, statusReason };
    if (typeof stats?.messagesTotal === 'number') setObj.messagesTotal = stats.messagesTotal;
    if (typeof stats?.threadsTotal === 'number') setObj.threadsTotal = stats.threadsTotal;
    if (stats?.lastSyncAt) setObj.lastSyncAt = stats.lastSyncAt;

    const doc = await MailboxAccountModel.findByIdAndUpdate(
      id,
      { $set: setObj },
      { new: true },
    ).lean<MailboxAccountDocument | null>();
    return doc ? stripAccountSecret(mapAccountDoc(doc)) : null;
  },

  async linkConnectedAccount(id: string, connectedAccountId: string): Promise<void> {
    if (!isDatabaseConfigured()) {
      const idx = memoryAccounts.findIndex((a) => a.id === id);
      if (idx >= 0) {
        memoryAccounts[idx] = {
          ...memoryAccounts[idx],
          connectedAccountId,
          hasOfflineRefreshToken: true,
        };
      }
      return;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return;
    await connectDB();
    await MailboxAccountModel.findByIdAndUpdate(id, { $set: { connectedAccountId } });
  },

  async healStatusByEmail(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;
    if (!isDatabaseConfigured()) {
      memoryAccounts = memoryAccounts.map((acc) =>
        acc.email === cleanEmail && acc.status !== 'connected'
          ? { ...acc, status: 'connected', statusReason: null, lastSyncAt: new Date().toISOString() }
          : acc,
      );
      return;
    }
    await connectDB();
    await MailboxAccountModel.updateMany(
      { email: cleanEmail, status: { $in: ['error', 'needs_reconnect', 'token_revoked'] } },
      { $set: { status: 'connected', statusReason: null, lastSyncAt: new Date() } },
    );
  },

  async patchAccount(
    id: string,
    patch: MailboxAccountPatchInput,
  ): Promise<MailboxAccountRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryAccounts.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      const next: MailboxAccountWithSecret = {
        ...memoryAccounts[idx],
        ...(patch.colorTag ? { colorTag: patch.colorTag } : {}),
        ...(patch.status ? { status: patch.status } : {}),
        updatedAt: new Date().toISOString(),
      };
      memoryAccounts[idx] = next;
      return stripAccountSecret(structuredClone(next));
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const setObj: Record<string, unknown> = {};
    if (patch.colorTag) setObj.colorTag = patch.colorTag;
    if (patch.status) setObj.status = patch.status;
    const doc = await MailboxAccountModel.findByIdAndUpdate(
      id,
      { $set: setObj },
      { new: true },
    ).lean<MailboxAccountDocument | null>();
    return doc ? stripAccountSecret(mapAccountDoc(doc)) : null;
  },

  async deleteAccount(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryAccounts.length;
      memoryAccounts = memoryAccounts.filter((a) => a.id !== id);
      return memoryAccounts.length < before;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await MailboxAccountModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  async listRules(): Promise<CleanupRuleRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryRules).map((r) => ({
        ...r,
        plainSummary: describeCleanupRule(r),
      }));
    }
    await connectDB();
    const docs = await CleanupRuleModel.find()
      .sort({ createdAt: -1 })
      .lean<CleanupRuleDocument[]>();
    return docs.map(mapRuleDoc);
  },

  async findRuleById(id: string): Promise<CleanupRuleRecord | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryRules.find((r) => r.id === id);
      return found ? { ...structuredClone(found), plainSummary: describeCleanupRule(found) } : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CleanupRuleModel.findById(id).lean<CleanupRuleDocument | null>();
    return doc ? mapRuleDoc(doc) : null;
  },

  async createRule(input: CleanupRuleCreateInput): Promise<CleanupRuleRecord> {
    const now = new Date().toISOString();
    if (!isDatabaseConfigured()) {
      const created: CleanupRuleRecord = {
        id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...input,
        firstRunCompleted: false,
        plainSummary: '',
        lastRunAt: null,
        createdAt: now,
        updatedAt: now,
      };
      created.plainSummary = describeCleanupRule(created);
      memoryRules.unshift(created);
      return structuredClone(created);
    }

    await connectDB();
    const doc = await CleanupRuleModel.create({
      ...input,
      firstRunCompleted: false,
    });
    return mapRuleDoc(doc.toObject());
  },

  async updateRule(
    id: string,
    patch: CleanupRulePatchInput & { firstRunCompleted?: boolean; lastRunAt?: Date },
  ): Promise<CleanupRuleRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryRules.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      const existing = memoryRules[idx];
      const next: CleanupRuleRecord = {
        ...existing,
        ...patch,
        conditions: patch.conditions
          ? { ...existing.conditions, ...patch.conditions }
          : existing.conditions,
        lastRunAt: patch.lastRunAt ? patch.lastRunAt.toISOString() : existing.lastRunAt,
        updatedAt: new Date().toISOString(),
      };
      next.plainSummary = describeCleanupRule(next);
      memoryRules[idx] = next;
      return structuredClone(next);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CleanupRuleModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true },
    ).lean<CleanupRuleDocument | null>();
    return doc ? mapRuleDoc(doc) : null;
  },

  async deleteRule(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryRules.length;
      memoryRules = memoryRules.filter((r) => r.id !== id);
      return memoryRules.length < before;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await CleanupRuleModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  async listRuns(filter: CleanupRunFilterInput): Promise<CleanupRunRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(
        memoryRuns
          .filter((r) => (!filter.accountId ? true : r.accountId === filter.accountId))
          .filter((r) => (!filter.ruleId ? true : r.ruleId === filter.ruleId))
          .filter((r) =>
            filter.dryRun === 'all' ? true : r.dryRun === (filter.dryRun === 'true'),
          )
          .filter((r) => (filter.hasErrors ? r.errors.length > 0 : true))
          .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
          .slice(0, filter.limit),
      );
    }

    await connectDB();
    const query: FilterQuery<CleanupRunDocument> = {};
    if (filter.accountId) query.accountId = filter.accountId;
    if (filter.ruleId) query.ruleId = filter.ruleId;
    if (filter.dryRun === 'true') query.dryRun = true;
    if (filter.dryRun === 'false') query.dryRun = false;
    if (filter.hasErrors) query['errors.0'] = { $exists: true };

    const docs = await CleanupRunModel.find(query)
      .sort({ startedAt: -1 })
      .limit(filter.limit)
      .lean<CleanupRunDocument[]>();
    return docs.map(mapRunDoc);
  },

  async findRunById(id: string): Promise<CleanupRunRecord | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryRuns.find((r) => r.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CleanupRunModel.findById(id).lean<CleanupRunDocument | null>();
    return doc ? mapRunDoc(doc) : null;
  },

  async createRun(input: CreateCleanupRunInput): Promise<CleanupRunRecord> {
    if (!isDatabaseConfigured()) {
      const created: CleanupRunRecord = {
        id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...input,
        undoneAt: null,
      };
      memoryRuns.unshift(created);
      return structuredClone(created);
    }

    await connectDB();
    const doc = await CleanupRunModel.create({
      ...input,
      undoAvailableUntil: input.undoAvailableUntil ? new Date(input.undoAvailableUntil) : null,
      startedAt: new Date(input.startedAt),
    });
    return mapRunDoc(doc.toObject());
  },

  async markRunUndone(id: string): Promise<CleanupRunRecord | null> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      const idx = memoryRuns.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      memoryRuns[idx] = { ...memoryRuns[idx], undoneAt: now.toISOString() };
      return structuredClone(memoryRuns[idx]);
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CleanupRunModel.findByIdAndUpdate(
      id,
      { $set: { undoneAt: now } },
      { new: true },
    ).lean<CleanupRunDocument | null>();
    return doc ? mapRunDoc(doc) : null;
  },

  async getSettings(): Promise<MailboxAutomationSettings> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memorySettings);
    }
    await connectDB();
    const doc = await SettingsModel.findOne({ singletonKey: 'global' })
      .select('mailboxAutomation')
      .lean<{ mailboxAutomation?: unknown } | null>();
    const parsed = mailboxAutomationSettingsSchema.safeParse(doc?.mailboxAutomation ?? {});
    return parsed.success ? parsed.data : structuredClone(DEFAULT_MAILBOX_AUTOMATION_SETTINGS);
  },

  async updateSettings(
    patch: MailboxAutomationSettingsPatchInput,
  ): Promise<MailboxAutomationSettings> {
    const current = await this.getSettings();
    const merged = mailboxAutomationSettingsSchema.parse({ ...current, ...patch });
    if (!isDatabaseConfigured()) {
      memorySettings = merged;
      return structuredClone(merged);
    }
    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { mailboxAutomation: merged } },
      { upsert: true, setDefaultsOnInsert: true },
    );
    return merged;
  },
};
