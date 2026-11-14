import { ok, withAdmin } from '@/lib/api';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const tokenMap = extractMailboxTokenMap(req.headers);
  const result = await mailboxService.testRule(params.id, tokenMap);
  return ok(result, { matched: result.totalMatched });
});
