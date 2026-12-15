import { NEWS_CRON_TIME_BUDGET_MS } from '@/constants/news';
import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { CronRunModel } from '@/models/cron-run.model';
import { newsService } from '@/services/news.service';

export const maxDuration = 60;

const runCron = withHandler(async (req) => {
  assertCronAuthorized(req);
  const startedAt = new Date();
  try {
    const result = await newsService.runDailyNewsCron(NEWS_CRON_TIME_BUDGET_MS);
    if (isDatabaseConfigured()) {
      await connectDB();
      await CronRunModel.create({
        jobName: 'linkedin-ideas',
        status: 'success',
        startedAt,
        finishedAt: new Date(),
        durationMs: Date.now() - startedAt.getTime(),
        summary: `Refreshed ${result.refreshedCategories.length} categories (${result.inserted} new, ${result.totalProcessed} processed).`,
      }).catch((err) => logger.warn('Failed to persist CronRun for linkedin-ideas', { error: err }));
    }
    return ok(result, { ranAt: startedAt.toISOString(), timeBudgetMs: NEWS_CRON_TIME_BUDGET_MS });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'LinkedIn ideas cron failed';
    if (isDatabaseConfigured()) {
      await connectDB().catch(() => undefined);
      await CronRunModel.create({
        jobName: 'linkedin-ideas',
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

export const GET = runCron;
export const POST = runCron;
