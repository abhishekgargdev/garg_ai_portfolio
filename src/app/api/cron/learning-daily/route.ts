import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { CronRunModel } from '@/models/cron-run.model';
import { learningService } from '@/services/learning.service';

export const maxDuration = 60;

/**
 * Scheduled daily cron (recommended 00:30 UTC = 06:00 IST) that prepares today's 5 topics
 * and surfaces spaced-repetition revisits.
 */
const runLearningDailyCron = withHandler(async (req) => {
  assertCronAuthorized(req);
  const startedAt = new Date();

  try {
    const result = await learningService.generateDailyTopics({ force: false });
    const durationMs = Date.now() - startedAt.getTime();

    if (isDatabaseConfigured()) {
      await connectDB();
      await CronRunModel.create({
        jobName: 'learning-daily',
        status: 'success',
        startedAt,
        finishedAt: new Date(),
        durationMs,
        summary: result.reusedExisting
          ? `Topics for ${result.dateKey} (IST) already prepared (${result.todayTopics.length} topics, ${result.dueReviewTopics.length} due for review).`
          : `Generated ${result.created.length} new learning topics for ${result.dateKey} (IST); ${result.dueReviewTopics.length} spaced-repetition revisits due.`,
      }).catch((err) => logger.warn('Failed to record CronRun for learning-daily', { error: err }));
    }

    return ok(
      {
        dateKey: result.dateKey,
        createdCount: result.created.length,
        todayCount: result.todayTopics.length,
        dueReviewCount: result.dueReviewTopics.length,
        reusedExisting: result.reusedExisting,
      },
      {
        scheduleIst: '06:00 IST (00:30 UTC)',
        durationMs,
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Learning daily cron failed';
    if (isDatabaseConfigured()) {
      await connectDB().catch(() => undefined);
      await CronRunModel.create({
        jobName: 'learning-daily',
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

export const GET = runLearningDailyCron;
export const POST = runLearningDailyCron;
