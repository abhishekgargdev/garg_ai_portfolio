import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

const runOptionsSchema = z
  .object({
    accountId: z.string().trim().min(1).optional(),
    forceDryRun: z.boolean().optional(),
  })
  .optional()
  .default({});

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const rawBody = await req.text();
  const parsed = runOptionsSchema.parse(rawBody ? JSON.parse(rawBody) : {});
  const tokenMap = extractMailboxTokenMap(req.headers);
  const runs = await mailboxService.executeRule(params.id, tokenMap, {
    accountId: parsed.accountId,
    forceDryRun: parsed.forceDryRun,
  });
  return ok({ runs }, { total: runs.length });
});
