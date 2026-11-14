import { ok, withAdmin } from '@/lib/api';
import { cleanupRunFilterSchema } from '@/lib/validators/mailboxes';
import { mailboxService } from '@/services/mailbox.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const parsed = cleanupRunFilterSchema.parse({
    accountId: sp.get('accountId') ?? undefined,
    ruleId: sp.get('ruleId') ?? undefined,
    dryRun: sp.get('dryRun') ?? undefined,
    hasErrors: sp.get('hasErrors') ?? undefined,
    limit: sp.get('limit') ?? undefined,
  });
  const items = await mailboxService.listRuns(parsed);
  return ok({ items }, { total: items.length });
});
