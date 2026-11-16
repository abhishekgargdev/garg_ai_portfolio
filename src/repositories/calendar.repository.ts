import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  CALENDAR_DEFAULTS,
  PUBLIC_SAFE_CALENDAR_TYPES,
  type PublicSafeCalendarEventType,
} from '@/constants/calendar';
import sampleCalendarEventsRaw from '@/data/samples/calendar-events.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { resolveValidTimezone } from '@/lib/linkedin/timezone';
import {
  CalendarEventModel,
  type CalendarEventDocument,
} from '@/models/calendar-event.model';
import { DEFAULT_CALENDAR_SETTINGS, SettingsModel } from '@/models/settings.model';
import type {
  CalendarEventCreateInput,
  CalendarEventUpdateInput,
  CalendarPresetCreateInput,
  CalendarPresetRecord,
  CalendarSettingsPatchInput,
  CalendarSettingsRecord,
  CalendarStoredSettings,
  CustomCalendarEventRecord,
} from '@/types/calendar';

const PUBLIC_TYPE_SET = new Set<string>(PUBLIC_SAFE_CALENDAR_TYPES);

function sanitizePublicTypes(types: unknown): PublicSafeCalendarEventType[] {
  if (!Array.isArray(types)) {
    return [...CALENDAR_DEFAULTS.DEFAULT_PUBLIC_TYPES];
  }
  const filtered = types
    .filter((t): t is PublicSafeCalendarEventType => typeof t === 'string' && PUBLIC_TYPE_SET.has(t));
  return Array.from(new Set(filtered));
}

function toRecord(doc: CalendarEventDocument | Record<string, unknown>): CustomCalendarEventRecord {
  const raw = doc as Record<string, unknown>;
  const id = raw._id ? String(raw._id) : String(raw.id ?? crypto.randomUUID());
  const createdAt =
    raw.createdAt instanceof Date
      ? raw.createdAt.toISOString()
      : typeof raw.createdAt === 'string'
        ? raw.createdAt
        : new Date().toISOString();
  const updatedAt =
    raw.updatedAt instanceof Date
      ? raw.updatedAt.toISOString()
      : typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : createdAt;

  return {
    id,
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    date: String(raw.date ?? ''),
    endDate: typeof raw.endDate === 'string' && raw.endDate ? raw.endDate : null,
    allDay: raw.allDay !== false,
    type: (raw.type as CustomCalendarEventRecord['type']) ?? 'custom',
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    link: String(raw.link ?? ''),
    isPublic: Boolean(raw.isPublic),
    color: (raw.color as CustomCalendarEventRecord['color']) ?? 'teal',
    createdAt,
    updatedAt,
  };
}

let inMemoryEvents: CustomCalendarEventRecord[] = (
  sampleCalendarEventsRaw as Array<Record<string, unknown>>
).map((raw) => toRecord(raw));

let inMemoryCalendarSettings: CalendarStoredSettings = {
  ...DEFAULT_CALENDAR_SETTINGS,
  publicTypes: [...DEFAULT_CALENDAR_SETTINGS.publicTypes],
  savedPresets: DEFAULT_CALENDAR_SETTINGS.savedPresets.map((p) => ({
    ...p,
    types: [...p.types],
    statuses: [...p.statuses],
    tags: [...p.tags],
  })),
};

function normalizeStoredSettings(
  raw: Partial<CalendarStoredSettings> | undefined | null,
): CalendarStoredSettings {
  return {
    publicEnabled:
      typeof raw?.publicEnabled === 'boolean'
        ? raw.publicEnabled
        : DEFAULT_CALENDAR_SETTINGS.publicEnabled,
    publicTypes:
      raw?.publicTypes !== undefined
        ? sanitizePublicTypes(raw.publicTypes)
        : [...DEFAULT_CALENDAR_SETTINGS.publicTypes],
    timezone: resolveValidTimezone(raw?.timezone ?? DEFAULT_CALENDAR_SETTINGS.timezone),
    icalTokenHash: typeof raw?.icalTokenHash === 'string' ? raw.icalTokenHash : null,
    icalTokenPrefix: typeof raw?.icalTokenPrefix === 'string' ? raw.icalTokenPrefix : null,
    icalTokenRotatedAt:
      typeof raw?.icalTokenRotatedAt === 'string' ? raw.icalTokenRotatedAt : null,
    savedPresets: Array.isArray(raw?.savedPresets)
      ? raw.savedPresets.map((p) => ({
          id: String(p.id),
          name: String(p.name),
          types: Array.isArray(p.types) ? [...p.types] : [],
          statuses: Array.isArray(p.statuses) ? [...p.statuses] : [],
          visibility: p.visibility ?? 'all',
          onlyAttention: Boolean(p.onlyAttention),
          tags: Array.isArray(p.tags) ? [...p.tags] : [],
        }))
      : DEFAULT_CALENDAR_SETTINGS.savedPresets.map((p) => ({
          ...p,
          types: [...p.types],
          statuses: [...p.statuses],
          tags: [...p.tags],
        })),
  };
}

function toPublicSettingsView(stored: CalendarStoredSettings): CalendarSettingsRecord {
  return {
    publicEnabled: stored.publicEnabled,
    publicTypes: stored.publicTypes,
    timezone: stored.timezone,
    icalConfigured: Boolean(stored.icalTokenHash),
    icalTokenPrefix: stored.icalTokenPrefix,
    icalTokenRotatedAt: stored.icalTokenRotatedAt,
    savedPresets: stored.savedPresets,
  };
}

export const calendarRepository = {
  async listEventsInRange(params: {
    from: string;
    to: string;
    publicOnly?: boolean;
  }): Promise<CustomCalendarEventRecord[]> {
    const { from, to, publicOnly = false } = params;

    if (!isDatabaseConfigured()) {
      return inMemoryEvents
        .filter((e) => {
          if (publicOnly && !e.isPublic) return false;
          const end = e.endDate || e.date;
          return e.date <= to && end >= from;
        })
        .sort((a, b) => a.date.localeCompare(b.date));
    }

    await connectDB();
    const filter: Record<string, unknown> = {
      $or: [
        { date: { $gte: from, $lte: to } },
        { date: { $lte: to }, endDate: { $gte: from } },
      ],
    };
    if (publicOnly) {
      filter.isPublic = true;
    }

    const docs = await CalendarEventModel.find(filter)
      .sort({ date: 1, createdAt: 1 })
      .lean();
    return docs.map((d) => toRecord(d as unknown as Record<string, unknown>));
  },

  async findEventById(id: string): Promise<CustomCalendarEventRecord | null> {
    if (!isDatabaseConfigured()) {
      return inMemoryEvents.find((e) => e.id === id) ?? null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CalendarEventModel.findById(id).lean();
    return doc ? toRecord(doc as unknown as Record<string, unknown>) : null;
  },

  async createEvent(input: CalendarEventCreateInput): Promise<CustomCalendarEventRecord> {
    const now = new Date().toISOString();
    if (!isDatabaseConfigured()) {
      const created: CustomCalendarEventRecord = {
        id: `cal_${crypto.randomBytes(8).toString('hex')}`,
        title: input.title,
        description: input.description ?? '',
        date: input.date,
        endDate: input.endDate ?? null,
        allDay: input.allDay ?? true,
        type: input.type ?? 'custom',
        tags: input.tags ?? [],
        link: input.link ?? '',
        isPublic: input.isPublic ?? false,
        color: input.color ?? 'teal',
        createdAt: now,
        updatedAt: now,
      };
      inMemoryEvents = [created, ...inMemoryEvents];
      return created;
    }

    await connectDB();
    const doc = await CalendarEventModel.create({
      title: input.title,
      description: input.description ?? '',
      date: input.date,
      endDate: input.endDate ?? null,
      allDay: input.allDay ?? true,
      type: input.type ?? 'custom',
      tags: input.tags ?? [],
      link: input.link ?? '',
      isPublic: input.isPublic ?? false,
      color: input.color ?? 'teal',
    });
    return toRecord(doc.toObject() as unknown as Record<string, unknown>);
  },

  async updateEvent(
    id: string,
    patch: CalendarEventUpdateInput,
  ): Promise<CustomCalendarEventRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = inMemoryEvents.findIndex((e) => e.id === id);
      if (idx === -1) return null;
      const updated: CustomCalendarEventRecord = {
        ...inMemoryEvents[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      inMemoryEvents[idx] = updated;
      return updated;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CalendarEventModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true },
    ).lean();
    return doc ? toRecord(doc as unknown as Record<string, unknown>) : null;
  },

  async deleteEvent(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = inMemoryEvents.length;
      inMemoryEvents = inMemoryEvents.filter((e) => e.id !== id);
      return inMemoryEvents.length < before;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const res = await CalendarEventModel.deleteOne({ _id: id });
    return res.deletedCount > 0;
  },

  async getStoredSettings(): Promise<CalendarStoredSettings> {
    if (!isDatabaseConfigured()) {
      return normalizeStoredSettings(inMemoryCalendarSettings);
    }
    await connectDB();
    const doc = await SettingsModel.findOne({ singletonKey: 'global' })
      .select('calendar')
      .lean();
    return normalizeStoredSettings(doc?.calendar);
  },

  async getSettings(): Promise<CalendarSettingsRecord> {
    const stored = await this.getStoredSettings();
    return toPublicSettingsView(stored);
  },

  async updateSettings(patch: CalendarSettingsPatchInput): Promise<CalendarSettingsRecord> {
    const current = await this.getStoredSettings();
    const next: CalendarStoredSettings = {
      ...current,
      ...(typeof patch.publicEnabled === 'boolean' ? { publicEnabled: patch.publicEnabled } : {}),
      ...(patch.publicTypes !== undefined
        ? { publicTypes: sanitizePublicTypes(patch.publicTypes) }
        : {}),
      ...(patch.timezone ? { timezone: resolveValidTimezone(patch.timezone) } : {}),
    };

    if (!isDatabaseConfigured()) {
      inMemoryCalendarSettings = next;
      return toPublicSettingsView(next);
    }

    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { calendar: next } },
      { upsert: true, new: true },
    );
    return toPublicSettingsView(next);
  },

  async saveIcsTokenHash(
    tokenHash: string,
    tokenPrefix: string,
  ): Promise<CalendarSettingsRecord> {
    const current = await this.getStoredSettings();
    const next: CalendarStoredSettings = {
      ...current,
      icalTokenHash: tokenHash,
      icalTokenPrefix: tokenPrefix,
      icalTokenRotatedAt: new Date().toISOString(),
    };

    if (!isDatabaseConfigured()) {
      inMemoryCalendarSettings = next;
      return toPublicSettingsView(next);
    }

    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { calendar: next } },
      { upsert: true, new: true },
    );
    return toPublicSettingsView(next);
  },

  async savePreset(input: CalendarPresetCreateInput): Promise<CalendarPresetRecord[]> {
    const current = await this.getStoredSettings();
    const preset: CalendarPresetRecord = {
      id: `preset_${crypto.randomBytes(6).toString('hex')}`,
      name: input.name,
      types: [...input.types],
      statuses: [...input.statuses],
      visibility: input.visibility,
      onlyAttention: input.onlyAttention,
      tags: [...input.tags],
    };
    const nextPresets = [...current.savedPresets.slice(0, 14), preset];
    const next: CalendarStoredSettings = {
      ...current,
      savedPresets: nextPresets,
    };

    if (!isDatabaseConfigured()) {
      inMemoryCalendarSettings = next;
      return nextPresets;
    }

    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { calendar: next } },
      { upsert: true },
    );
    return nextPresets;
  },

  async deletePreset(id: string): Promise<CalendarPresetRecord[]> {
    const current = await this.getStoredSettings();
    const nextPresets = current.savedPresets.filter((p) => p.id !== id);
    const next: CalendarStoredSettings = {
      ...current,
      savedPresets: nextPresets,
    };

    if (!isDatabaseConfigured()) {
      inMemoryCalendarSettings = next;
      return nextPresets;
    }

    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { calendar: next } },
      { upsert: true },
    );
    return nextPresets;
  },
};
