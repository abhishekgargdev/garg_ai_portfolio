import { MAILBOX_CRON_TIME_BUDGET_MS } from '@/constants/mailboxes';
import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { CronRunModel } from '@/models/cron-run.model';
import { mailboxService } from '@/services/mailbox.service';

export const maxDuration = 60;

const runMailboxCleanupCron = withHandler(async (req) => {
  assertCronAuthorized(req);

  const startedAt = new Date();
  try {
    const result = await mailboxService.runScheduledCleanupCron(MAILBOX_CRON_TIME_BUDGET_MS);
    const totalTrashed = result.runs.reduce((acc, r) => acc + r.trashed, 0);
    const totalDeleted = result.runs.reduce((acc, r) => acc + r.deleted, 0);
    const totalErrors = result.runs.reduce((acc, r) => acc + r.errors.length, 0);

    if (isDatabaseConfigured()) {
      await connectDB();
      await CronRunModel.create({
        jobName: 'mailbox-cleanup',
        status: totalErrors > 0 ? 'failed' : 'success',
        startedAt,
        finishedAt: new Date(),
        durationMs: Date.now() - startedAt.getTime(),
        summary:
          result.skippedReason ??
          `Processed ${result.processedPairs} pair(s) (${result.remainingPairs} remaining): ${totalTrashed} trashed, ${totalDeleted} deleted, ${totalErrors} error(s).`,
      }).catch((err) => logger.warn('Failed to persist CronRun log for mailbox-cleanup', { error: err }));
    }

    return ok(result, {
      ranAt: startedAt.toISOString(),
      timeBudgetMs: MAILBOX_CRON_TIME_BUDGET_MS,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Mailbox cleanup cron failed';
    if (isDatabaseConfigured()) {
      await connectDB().catch(() => undefined);
      await CronRunModel.create({
        jobName: 'mailbox-cleanup',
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

export const GET = runMailboxCleanupCron;
export const POST = runMailboxCleanupCron;
