import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { CronRunModel } from '@/models/cron-run.model';
import { backupService } from '@/services/backup.service';

export const maxDuration = 60;

const runBackupCron = withHandler(async (req) => {
  assertCronAuthorized(req);
  const startedAt = new Date();
  try {
    const result = await backupService.runCloudinarySnapshot('cron', 'cron:backup-weekly');
    if (isDatabaseConfigured()) {
      await connectDB();
      await CronRunModel.create({
        jobName: 'backup-weekly',
        status: 'success',
        startedAt,
        finishedAt: new Date(),
        durationMs: Date.now() - startedAt.getTime(),
        summary: result.skipped
          ? (result.reason ?? 'Weekly backup skipped')
          : `Uploaded weekly snapshot (${result.snapshot?.totalDocuments ?? 0} docs, ${result.snapshot?.bytes ?? 0} bytes).`,
      }).catch((err) => logger.warn('Failed to persist CronRun for backup-weekly', { error: err }));
    }
    return ok(result, { ranAt: startedAt.toISOString() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Weekly backup cron failed';
    if (isDatabaseConfigured()) {
      await connectDB().catch(() => undefined);
      await CronRunModel.create({
        jobName: 'backup-weekly',
        status: 'failed',
        startedAt,
        finishedAt: new Date(),
        durationMs: Date.now() - startedAt.getTime(),
        summary: message.slice(0, 400),
      }).catch(() => undefined);
    }
    throw err;
  }
});

export const GET = runBackupCron;
export const POST = runBackupCron;
