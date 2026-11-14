import { ok, withAdmin } from '@/lib/api';
import { mailboxBulkActionSchema } from '@/lib/validators/mailboxes';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = mailboxBulkActionSchema.parse(body);
  const tokenMap = extractMailboxTokenMap(req.headers);
  const result = await mailboxService.applyBulkAction(parsed, tokenMap);
  return ok(result, { affected: result.affected });
});
