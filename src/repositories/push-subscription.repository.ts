import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  DEFAULT_PUSH_PREFERENCES,
  DEFAULT_PUSH_QUIET_HOURS,
  type PushEventType,
} from '@/constants/push';
import { decrypt, encrypt } from '@/lib/crypto';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import {
  PushSubscriptionModel,
  type PushSubscriptionDocument,
} from '@/models/push-subscription.model';
import type {
  PushQuietHours,
  PushSubscriptionDto,
  PushUpdateSubscriptionInput,
  StoredPushSubscription,
} from '@/types/push';

let memorySubscriptions: StoredPushSubscription[] = [];

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const ms = Date.parse(String(value));
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function summarizeEndpoint(endpoint: string): { host: string; suffix: string } {
  try {
    const parsed = new URL(endpoint);
    return {
      host: parsed.hostname,
      suffix: endpoint.slice(-10),
    };
  } catch {
    return { host: 'push-endpoint', suffix: endpoint.slice(-10) };
  }
}

function normalizePreferences(raw: unknown): Record<PushEventType, boolean> {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<Record<PushEventType, boolean>>) : {};
  return {
    ...DEFAULT_PUSH_PREFERENCES,
    ...obj,
  };
}

function normalizeQuietHours(raw: unknown): PushQuietHours {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<PushQuietHours>) : {};
  return {
    enabled: Boolean(obj.enabled ?? DEFAULT_PUSH_QUIET_HOURS.enabled),
    startHour:
      typeof obj.startHour === 'number' ? obj.startHour : DEFAULT_PUSH_QUIET_HOURS.startHour,
    endHour: typeof obj.endHour === 'number' ? obj.endHour : DEFAULT_PUSH_QUIET_HOURS.endHour,
    timezone: obj.timezone || DEFAULT_PUSH_QUIET_HOURS.timezone,
  };
}

function mapDoc(doc: PushSubscriptionDocument): StoredPushSubscription {
  const { host, suffix } = summarizeEndpoint(doc.endpoint);
  return {
    id: String(doc._id),
    endpoint: doc.endpoint,
    keysEnc: doc.keysEnc,
    endpointHost: host,
    endpointSuffix: suffix,
    deviceLabel: doc.deviceLabel || 'Admin Browser',
    userAgent: doc.userAgent || '',
    enabled: Boolean(doc.enabled),
    preferences: normalizePreferences(doc.preferences),
    quietHours: normalizeQuietHours(doc.quietHours),
    failureCount: typeof doc.failureCount === 'number' ? doc.failureCount : 0,
    lastSuccessAt: toIsoOrNull(doc.lastSuccessAt),
    lastFailureAt: toIsoOrNull(doc.lastFailureAt),
    lastError: doc.lastError ?? null,
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

export function toPushSubscriptionDto(record: StoredPushSubscription): PushSubscriptionDto {
  const rest: Partial<StoredPushSubscription> = { ...record };
  delete rest.endpoint;
  delete rest.keysEnc;
  return rest as PushSubscriptionDto;
}

export function encryptPushKeys(keys: { p256dh: string; auth: string }): string {
  return encrypt(JSON.stringify(keys));
}

export function decryptPushKeys(keysEnc: string): { p256dh: string; auth: string } | null {
  try {
    const raw = decrypt(keysEnc);
    const parsed = JSON.parse(raw) as { p256dh?: string; auth?: string };
    if (parsed.p256dh && parsed.auth) {
      return { p256dh: parsed.p256dh, auth: parsed.auth };
    }
    return null;
  } catch {
    return null;
  }
}

export const pushSubscriptionRepository = {
  async listAll(): Promise<StoredPushSubscription[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memorySubscriptions);
    }
    await connectDB();
    const docs = await PushSubscriptionModel.find({})
      .sort({ createdAt: -1 })
      .lean<PushSubscriptionDocument[]>();
    return docs.map(mapDoc);
  },

  async findById(id: string): Promise<StoredPushSubscription | null> {
    if (!isDatabaseConfigured()) {
      const found = memorySubscriptions.find((s) => s.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await PushSubscriptionModel.findById(id).lean<PushSubscriptionDocument | null>();
    return doc ? mapDoc(doc) : null;
  },

  async upsert(input: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    deviceLabel: string;
    userAgent: string;
    preferences?: Partial<Record<PushEventType, boolean>>;
    quietHours?: Partial<PushQuietHours>;
  }): Promise<StoredPushSubscription> {
    const keysEnc = encryptPushKeys(input.keys);
    const prefs = normalizePreferences(input.preferences);
    const quietHours = normalizeQuietHours(input.quietHours);
    const { host, suffix } = summarizeEndpoint(input.endpoint);

    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const idx = memorySubscriptions.findIndex((s) => s.endpoint === input.endpoint);
      if (idx >= 0) {
        const updated: StoredPushSubscription = {
          ...memorySubscriptions[idx],
          keysEnc,
          deviceLabel: input.deviceLabel,
          userAgent: input.userAgent.slice(0, 300),
          enabled: true,
          failureCount: 0,
          lastError: null,
          preferences: input.preferences ? prefs : memorySubscriptions[idx].preferences,
          quietHours: input.quietHours ? quietHours : memorySubscriptions[idx].quietHours,
          updatedAt: now,
        };
        memorySubscriptions[idx] = updated;
        return structuredClone(updated);
      }
      const created: StoredPushSubscription = {
        id: `push-${crypto.randomUUID().slice(0, 8)}`,
        endpoint: input.endpoint,
        keysEnc,
        endpointHost: host,
        endpointSuffix: suffix,
        deviceLabel: input.deviceLabel,
        userAgent: input.userAgent.slice(0, 300),
        enabled: true,
        preferences: prefs,
        quietHours,
        failureCount: 0,
        lastSuccessAt: null,
        lastFailureAt: null,
        lastError: null,
        createdAt: now,
        updatedAt: now,
      };
      memorySubscriptions = [created, ...memorySubscriptions];
      return structuredClone(created);
    }

    await connectDB();
    const doc = await PushSubscriptionModel.findOneAndUpdate(
      { endpoint: input.endpoint },
      {
        $set: {
          keysEnc,
          deviceLabel: input.deviceLabel,
          userAgent: input.userAgent.slice(0, 300),
          enabled: true,
          failureCount: 0,
          lastError: null,
          ...(input.preferences ? { preferences: prefs } : {}),
          ...(input.quietHours ? { quietHours } : {}),
        },
        $setOnInsert: {
          endpoint: input.endpoint,
          ...(input.preferences ? {} : { preferences: prefs }),
          ...(input.quietHours ? {} : { quietHours }),
        },
      },
      { upsert: true, new: true },
    ).lean<PushSubscriptionDocument>();

    return mapDoc(doc);
  },

  async update(
    id: string,
    patch: PushUpdateSubscriptionInput & {
      failureCount?: number;
      lastSuccessAt?: Date | null;
      lastFailureAt?: Date | null;
      lastError?: string | null;
    },
  ): Promise<StoredPushSubscription | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const mergedPrefs = patch.preferences
      ? normalizePreferences({ ...existing.preferences, ...patch.preferences })
      : existing.preferences;
    const mergedQuiet = patch.quietHours
      ? normalizeQuietHours({ ...existing.quietHours, ...patch.quietHours })
      : existing.quietHours;

    if (!isDatabaseConfigured()) {
      const idx = memorySubscriptions.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      const next: StoredPushSubscription = {
        ...existing,
        deviceLabel: patch.deviceLabel ?? existing.deviceLabel,
        enabled: patch.enabled ?? existing.enabled,
        preferences: mergedPrefs,
        quietHours: mergedQuiet,
        failureCount: patch.failureCount ?? existing.failureCount,
        lastSuccessAt:
          patch.lastSuccessAt === undefined
            ? existing.lastSuccessAt
            : toIsoOrNull(patch.lastSuccessAt),
        lastFailureAt:
          patch.lastFailureAt === undefined
            ? existing.lastFailureAt
            : toIsoOrNull(patch.lastFailureAt),
        lastError: patch.lastError === undefined ? existing.lastError : patch.lastError,
        updatedAt: new Date().toISOString(),
      };
      memorySubscriptions[idx] = next;
      return structuredClone(next);
    }

    await connectDB();
    const updateDoc: Record<string, unknown> = {
      preferences: mergedPrefs,
      quietHours: mergedQuiet,
    };
    if (patch.deviceLabel !== undefined) updateDoc.deviceLabel = patch.deviceLabel;
    if (patch.enabled !== undefined) updateDoc.enabled = patch.enabled;
    if (patch.failureCount !== undefined) updateDoc.failureCount = patch.failureCount;
    if (patch.lastSuccessAt !== undefined) updateDoc.lastSuccessAt = patch.lastSuccessAt;
    if (patch.lastFailureAt !== undefined) updateDoc.lastFailureAt = patch.lastFailureAt;
    if (patch.lastError !== undefined) updateDoc.lastError = patch.lastError;

    const updated = await PushSubscriptionModel.findByIdAndUpdate(
      id,
      { $set: updateDoc },
      { new: true },
    ).lean<PushSubscriptionDocument | null>();
    return updated ? mapDoc(updated) : null;
  },

  async delete(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memorySubscriptions.length;
      memorySubscriptions = memorySubscriptions.filter((s) => s.id !== id);
      return memorySubscriptions.length < before;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const res = await PushSubscriptionModel.findByIdAndDelete(id);
    return Boolean(res);
  },

  async deleteByEndpoint(endpoint: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memorySubscriptions.length;
      memorySubscriptions = memorySubscriptions.filter((s) => s.endpoint !== endpoint);
      return memorySubscriptions.length < before;
    }
    await connectDB();
    const res = await PushSubscriptionModel.deleteOne({ endpoint });
    return res.deletedCount > 0;
  },
};
