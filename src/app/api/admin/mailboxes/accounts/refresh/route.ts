import { z } from 'zod';
import { ok, withAdmin } from '@/lib/api';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const maxDuration = 60;

const refreshSchema = z
  .object({
    accountId: z.string().trim().min(1).optional(),
  })
  .optional()
  .default({});

export const POST = withAdmin(async (req) => {
  const rawBody = await req.text();
  const parsed = refreshSchema.parse(rawBody ? JSON.parse(rawBody) : {});
  const tokenMap = extractMailboxTokenMap(req.headers);
  const result = await mailboxService.refreshAccounts(tokenMap, {
    accountId: parsed.accountId,
  });
  return ok(result);
});
