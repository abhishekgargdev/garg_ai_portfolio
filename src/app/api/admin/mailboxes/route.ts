import { ok, withAdmin } from '@/lib/api';
import { mailboxConnectSchema } from '@/lib/validators/mailboxes';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';

export const GET = withAdmin(async () => {
  const overview = await mailboxService.getOverview();
  return ok(overview, {
    accounts: overview.accounts.length,
    rules: overview.rules.length,
  });
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = mailboxConnectSchema.parse(body);
  const tokenMap = extractMailboxTokenMap(req.headers);
  const account = await mailboxService.connectAccount(parsed, tokenMap);
  return ok(account, {}, 201);
});
