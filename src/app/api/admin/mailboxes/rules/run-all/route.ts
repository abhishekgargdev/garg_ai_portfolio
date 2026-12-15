import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const maxDuration = 60;

const runAllSchema = z
  .object({
    accountId: z.string().trim().min(1).optional(),
    promoteDryRun: z.boolean().optional().default(false),
    forceDryRun: z.boolean().optional().default(false),
  })
  .optional()
  .default({});

export const POST = withAdmin(async (req) => {
  const rawBody = await req.text();
  const parsed = runAllSchema.parse(rawBody ? JSON.parse(rawBody) : {});
  const tokenMap = extractMailboxTokenMap(req.headers);
  const result = await mailboxService.runAllActiveRules(tokenMap, {
    accountId: parsed.accountId,
    promoteDryRun: parsed.promoteDryRun,
    forceDryRun: parsed.forceDryRun,
  });
  return ok(result);
});
