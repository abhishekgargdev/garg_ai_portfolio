import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const maxDuration = 60;

const runAllSchema = z
  .object({
    accountId: z.string().trim().min(1).optional(),
    cursor: z.coerce.number().int().min(0).optional().default(0),
    batchSize: z.coerce.number().int().min(1).max(25).optional().default(1),
    timeBudgetMs: z.coerce.number().int().min(2_000).max(20_000).optional().default(6_500),
    promoteDryRun: z.boolean().optional().default(false),
    forceDryRun: z.boolean().optional().default(false),
    skipAutoRefresh: z.boolean().optional().default(true),
  })
  .optional()
  .default({});

export const POST = withAdmin(async (req) => {
  const rawBody = await req.text();
  const parsed = runAllSchema.parse(rawBody ? JSON.parse(rawBody) : {});
  const tokenMap = extractMailboxTokenMap(req.headers);
  const result = await mailboxService.runAllActiveRules(tokenMap, {
    accountId: parsed.accountId,
    cursor: parsed.cursor,
    batchSize: parsed.batchSize,
    timeBudgetMs: parsed.timeBudgetMs,
    promoteDryRun: parsed.promoteDryRun,
    forceDryRun: parsed.forceDryRun,
    skipAutoRefresh: parsed.skipAutoRefresh,
  });
  return ok(result);
});
