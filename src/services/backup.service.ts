import fs from 'node:fs/promises';
import path from 'node:path';
import {
  BACKUP_COLLECTIONS,
  BACKUP_SCHEMA_VERSION,
  type BackupCollectionKey,
} from '@/constants/system';
import { isCloudinaryConfigured, uploadRawJsonBackup } from '@/lib/cloudinary';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { sanitizeBackupDocument } from '@/lib/system/helpers';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { systemRepository } from '@/repositories/system.repository';
import { systemSettingsService } from '@/services/system-settings.service';
import type {
  BackupImportPayload,
  BackupImportPreviewDto,
  BackupSnapshotRecordDto,
} from '@/types/system';

interface AuditActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

const SAMPLE_FILE_MAP: Partial<Record<BackupCollectionKey, string>> = {
  profile: 'profile.json',
  about: 'about.json',
  experience: 'experience.json',
  education: 'education.json',
  skills: 'skills.json',
  projects: 'projects.json',
  articles: 'articles.json',
  certifications: 'certifications.json',
  achievements: 'achievements.json',
  testimonials: 'testimonials.json',
  journey: 'journey.json',
  beyond: 'beyond.json',
  targets: 'targets.sample.json',
};

const VALID_COLLECTION_SET = new Set<string>(BACKUP_COLLECTIONS);

export const backupService = {
  async exportSnapshot(
    requestedCollections?: BackupCollectionKey[],
    actor?: AuditActor,
  ): Promise<{
    schemaVersion: string;
    exportedAt: string;
    app: string;
    collections: Record<string, Array<Record<string, unknown>>>;
    totalDocuments: number;
  }> {
    const selected: BackupCollectionKey[] =
      requestedCollections && requestedCollections.length > 0
        ? requestedCollections.filter((c) => VALID_COLLECTION_SET.has(c))
        : [...BACKUP_COLLECTIONS];

    const collections: Record<string, Array<Record<string, unknown>>> = {};
    let totalDocuments = 0;

    if (!isDatabaseConfigured()) {
      const settings = await systemRepository.getSettings();
      const prompts = await systemRepository.listPromptTemplates();
      for (const col of selected) {
        if (col === 'settings') {
          collections[col] = [sanitizeBackupDocument(settings as unknown as Record<string, unknown>)];
        } else if (col === 'promptTemplates') {
          collections[col] = prompts.map((p) =>
            sanitizeBackupDocument(p as unknown as Record<string, unknown>),
          );
        } else {
          collections[col] = [];
        }
        totalDocuments += collections[col].length;
      }
    } else {
      await connectDB();
      await Promise.all(
        selected.map(async (col) => {
          const model = systemRepository.getBackupModel(col);
          const docs = await model.find().lean<Array<Record<string, unknown>>>();
          const sanitized = docs.map((d) => sanitizeBackupDocument(d));
          collections[col] = sanitized;
          totalDocuments += sanitized.length;
        }),
      );
    }

    const payload = {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'abhishek-garg-portfolio',
      collections,
      totalDocuments,
    };

    if (actor) {
      await auditLogRepository.record({
        action: 'backup.export',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'backup',
        entityId: selected.length === BACKUP_COLLECTIONS.length ? 'full' : selected.join(','),
        after: { collections: selected, totalDocuments },
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Exported ${totalDocuments} document(s) across ${selected.length} collection(s)`,
      });
    }

    return payload;
  },

  async importSnapshot(
    input: BackupImportPayload,
    actor: AuditActor,
  ): Promise<BackupImportPreviewDto> {
    const warnings: string[] = [];
    if (input.backup.schemaVersion !== BACKUP_SCHEMA_VERSION) {
      warnings.push(
        `Backup schema version (${input.backup.schemaVersion}) differs from current (${BACKUP_SCHEMA_VERSION}). Review fields before applying.`,
      );
    }

    const incomingKeys = Object.keys(input.backup.collections);
    const allowedKeys = incomingKeys.filter((k): k is BackupCollectionKey => {
      if (!VALID_COLLECTION_SET.has(k)) {
        warnings.push(`Ignored unrecognized collection "${k}".`);
        return false;
      }
      if (input.collections && input.collections.length > 0) {
        return input.collections.includes(k as BackupCollectionKey);
      }
      return true;
    });

    const summary: BackupImportPreviewDto['summary'] = [];
    const appliedCounts: Record<string, number> = {};

    if (!isDatabaseConfigured()) {
      for (const col of allowedKeys) {
        const docs = input.backup.collections[col] ?? [];
        summary.push({
          collection: col,
          incomingCount: docs.length,
          existingCount: 0,
          wouldInsert: docs.length,
          wouldUpdate: 0,
          skipped: 0,
        });
      }
      if (!input.dryRun) {
        warnings.push(
          'MongoDB is not configured in this preview environment; dry-run validation succeeded without modifying external DB.',
        );
      }
      return {
        dryRun: input.dryRun,
        schemaVersion: input.backup.schemaVersion,
        mode: input.mode,
        valid: allowedKeys.length > 0,
        summary,
        warnings,
        ...(input.dryRun ? {} : { appliedCounts }),
      };
    }

    await connectDB();

    for (const col of allowedKeys) {
      const model = systemRepository.getBackupModel(col);
      const rawDocs = input.backup.collections[col] ?? [];
      const sanitizedDocs = rawDocs.map((d) => sanitizeBackupDocument(d));
      const existingCount = await model.countDocuments();

      let wouldInsert = 0;
      let wouldUpdate = 0;
      let skipped = 0;

      if (input.mode === 'replace') {
        wouldInsert = sanitizedDocs.length;
      } else {
        for (const doc of sanitizedDocs) {
          if (doc._id) {
            const exists = await model.exists({ _id: doc._id });
            if (exists) wouldUpdate += 1;
            else wouldInsert += 1;
          } else if (typeof doc.slug === 'string' && doc.slug) {
            const exists = await model.exists({ slug: doc.slug });
            if (exists) wouldUpdate += 1;
            else wouldInsert += 1;
          } else if (col === 'settings') {
            wouldUpdate += 1;
          } else {
            wouldInsert += 1;
          }
        }
      }

      if (!input.dryRun) {
        if (input.mode === 'replace' && col !== 'settings') {
          await model.deleteMany({});
        }
        let written = 0;
        for (const doc of sanitizedDocs) {
          try {
            if (col === 'settings') {
              const rest = { ...doc };
              delete rest._id;
              await model.findOneAndUpdate(
                { singletonKey: 'global' },
                { $set: rest },
                { upsert: true },
              );
              written += 1;
            } else if (doc._id) {
              await model.findOneAndUpdate({ _id: doc._id }, { $set: doc }, { upsert: true });
              written += 1;
            } else if (typeof doc.slug === 'string' && doc.slug) {
              await model.findOneAndUpdate({ slug: doc.slug }, { $set: doc }, { upsert: true });
              written += 1;
            } else {
              await model.create(doc);
              written += 1;
            }
          } catch {
            skipped += 1;
          }
        }
        appliedCounts[col] = written;
      }

      summary.push({
        collection: col,
        incomingCount: sanitizedDocs.length,
        existingCount,
        wouldInsert,
        wouldUpdate,
        skipped,
      });
    }

    if (!input.dryRun) {
      await auditLogRepository.record({
        action: 'backup.import',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'backup',
        entityId: input.mode,
        after: { mode: input.mode, appliedCounts },
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Imported backup (${input.mode}) across ${allowedKeys.length} collection(s)`,
      });
    }

    return {
      dryRun: input.dryRun,
      schemaVersion: input.backup.schemaVersion,
      mode: input.mode,
      valid: allowedKeys.length > 0,
      summary,
      warnings,
      ...(input.dryRun ? {} : { appliedCounts }),
    };
  },

  async runCloudinarySnapshot(
    trigger: 'manual' | 'cron',
    actorEmail: string,
  ): Promise<{ skipped?: boolean; reason?: string; snapshot?: BackupSnapshotRecordDto }> {
    if (trigger === 'cron') {
      const enabled = await systemSettingsService.isCronEnabled('weeklyBackup');
      const settings = await systemRepository.getSettings();
      if (!enabled || !settings.backupSchedule?.weeklyEnabled) {
        return { skipped: true, reason: 'Weekly backup cron or schedule is disabled in Settings.' };
      }
    }

    const exported = await this.exportSnapshot();
    const jsonText = JSON.stringify(exported, null, 2);
    const bytes = Buffer.byteLength(jsonText, 'utf8');
    const dateStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    let cloudinaryUrl: string | null = null;
    let cloudinaryPublicId: string | null = null;

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadRawJsonBackup(jsonText, `portfolio-backup-${dateStamp}`);
      cloudinaryUrl = uploaded.url;
      cloudinaryPublicId = uploaded.publicId;
    }

    const snapshot = await systemRepository.recordBackupSnapshot({
      schemaVersion: exported.schemaVersion,
      trigger,
      collections: Object.keys(exported.collections) as BackupCollectionKey[],
      totalDocuments: exported.totalDocuments,
      bytes,
      cloudinaryUrl,
      cloudinaryPublicId,
      createdBy: actorEmail,
    });

    return { snapshot };
  },

  async listHistory(): Promise<{
    history: BackupSnapshotRecordDto[];
    schedule: { weeklyEnabled: boolean; retentionCount: number };
    cloudinaryConfigured: boolean;
  }> {
    const [history, settings] = await Promise.all([
      systemRepository.listBackupHistory(),
      systemRepository.getSettings(),
    ]);

    return {
      history,
      schedule: settings.backupSchedule ?? { weeklyEnabled: true, retentionCount: 8 },
      cloudinaryConfigured: isCloudinaryConfigured(),
    };
  },

  async seedFromSamples(
    options: { collections?: BackupCollectionKey[]; overwriteExisting?: boolean },
    actor: AuditActor,
  ): Promise<{ seeded: Record<string, number>; skipped: string[] }> {
    const targetCollections = (
      options.collections && options.collections.length > 0
        ? options.collections
        : (Object.keys(SAMPLE_FILE_MAP) as BackupCollectionKey[])
    ).filter((c) => Boolean(SAMPLE_FILE_MAP[c]));

    const samplesBaseDir = path.resolve(process.cwd(), 'src', 'data', 'samples');
    const seeded: Record<string, number> = {};
    const skipped: string[] = [];

    if (!isDatabaseConfigured()) {
      for (const col of targetCollections) {
        seeded[col] = 0;
      }
      skipped.push('MongoDB is not configured; sample seed preview completed without DB writes.');
      return { seeded, skipped };
    }

    await connectDB();

    for (const col of targetCollections) {
      const filename = SAMPLE_FILE_MAP[col];
      if (!filename) continue;
      const resolved = path.resolve(samplesBaseDir, filename);
      if (!resolved.startsWith(samplesBaseDir + path.sep)) {
        skipped.push(col);
        continue;
      }

      try {
        const raw = await fs.readFile(resolved, 'utf8');
        const parsed: unknown = JSON.parse(raw);
        const docs: Array<Record<string, unknown>> = Array.isArray(parsed)
          ? (parsed as Array<Record<string, unknown>>)
          : parsed && typeof parsed === 'object'
            ? [parsed as Record<string, unknown>]
            : [];

        const model = systemRepository.getBackupModel(col);
        const existingCount = await model.countDocuments();
        if (existingCount > 0 && !options.overwriteExisting) {
          skipped.push(`${col} (${existingCount} existing)`);
          continue;
        }

        if (options.overwriteExisting && col !== 'settings') {
          await model.deleteMany({});
        }

        let inserted = 0;
        for (const doc of docs) {
          const clean = sanitizeBackupDocument(doc);
          try {
            await model.create(clean);
            inserted += 1;
          } catch {
            // Skip individual conflicting docs cleanly
          }
        }
        seeded[col] = inserted;
      } catch {
        skipped.push(col);
      }
    }

    await auditLogRepository.record({
      action: 'backup.seed',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'backup',
      entityId: 'seed',
      after: { seeded, skipped },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Seeded collections from sample fixtures`,
    });

    return { seeded, skipped };
  },
};
