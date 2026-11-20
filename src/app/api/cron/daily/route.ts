import { z } from 'zod';
import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { DAILY_CRON_TASK_NAMES } from '@/lib/validators/connections';
import { runUnifiedDailyCron } from '@/services/tokenHealth.service';

const dailyCronParamsSchema = z.object({
  task: z.enum(['all', ...DAILY_CRON_TASK_NAMES]).optional().default('all'),
  dryRun: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1')
    .default(false),
});

const runDailyCron = withHandler(async (req) => {
  assertCronAuthorized(req);

  const body =
    req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  const { task, dryRun } = dailyCronParamsSchema.parse({
    task: req.nextUrl.searchParams.get('task') ?? body?.task ?? undefined,
    dryRun: req.nextUrl.searchParams.get('dryRun') ?? body?.dryRun ?? undefined,
  });

  const result = await runUnifiedDailyCron(task, { dryRun });
  const res = ok(result, {
    task,
    dryRun,
    ranAt: result.ranAt,
    durationMs: result.durationMs,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
});

export const GET = runDailyCron;
export const POST = runDailyCron;
