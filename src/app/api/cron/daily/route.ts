import { z } from 'zod';
import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { DAILY_CRON_BATCH_FILTERS, DAILY_CRON_TASK_NAMES } from '@/lib/validators/connections';
import { runUnifiedDailyCron } from '@/services/tokenHealth.service';

export const maxDuration = 60;

const dailyCronParamsSchema = z.object({
  task: z.enum(['all', ...DAILY_CRON_TASK_NAMES]).optional().default('all'),
  batch: z.enum(DAILY_CRON_BATCH_FILTERS).optional().default('all'),
  dryRun: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1')
    .default(false),
  resumeFromCursor: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => (v === undefined ? true : v === true || v === 'true' || v === '1'))
    .default(true),
});

const runDailyCron = withHandler(async (req) => {
  assertCronAuthorized(req);

  const body =
    req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  const { task, batch, dryRun, resumeFromCursor } = dailyCronParamsSchema.parse({
    task: req.nextUrl.searchParams.get('task') ?? body?.task ?? undefined,
    batch: req.nextUrl.searchParams.get('batch') ?? body?.batch ?? undefined,
    dryRun: req.nextUrl.searchParams.get('dryRun') ?? body?.dryRun ?? undefined,
    resumeFromCursor:
      req.nextUrl.searchParams.get('resumeFromCursor') ?? body?.resumeFromCursor ?? undefined,
  });

  const result = await runUnifiedDailyCron(task, { dryRun, batch, resumeFromCursor });
  const res = ok(result, {
    task,
    batch,
    dryRun,
    deferredCount: result.deferredTasks.length,
    hasMoreBatches: result.hasMoreBatches,
    ranAt: result.ranAt,
    durationMs: result.durationMs,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
});

export const GET = runDailyCron;
export const POST = runDailyCron;
