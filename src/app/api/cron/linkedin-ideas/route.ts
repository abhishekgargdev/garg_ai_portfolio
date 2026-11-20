import { NEWS_CRON_TIME_BUDGET_MS } from '@/constants/news';
import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { newsService } from '@/services/news.service';

const runCron = withHandler(async (req) => {
  assertCronAuthorized(req);
  const result = await newsService.runDailyNewsCron(NEWS_CRON_TIME_BUDGET_MS);
  return ok(result, { ranAt: new Date().toISOString() });
});

export const GET = runCron;
export const POST = runCron;
