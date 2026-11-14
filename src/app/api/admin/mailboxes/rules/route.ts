import { ok, withAdmin } from '@/lib/api';
import { cleanupRuleCreateSchema } from '@/lib/validators/mailboxes';
import { mailboxService } from '@/services/mailbox.service';

export const GET = withAdmin(async () => {
  const items = await mailboxService.listRules();
  return ok({ items }, { total: items.length });
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = cleanupRuleCreateSchema.parse(body);
  const created = await mailboxService.createRule(parsed);
  return ok(created, {}, 201);
});
