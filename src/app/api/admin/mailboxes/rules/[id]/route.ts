import { ok, withAdmin } from '@/lib/api';
import { cleanupRulePatchSchema } from '@/lib/validators/mailboxes';
import { mailboxService } from '@/services/mailbox.service';

export const PATCH = withAdmin<{ id: string }>(async (req, { params }) => {
  const body = await req.json();
  const parsed = cleanupRulePatchSchema.parse(body);
  const updated = await mailboxService.updateRule(params.id, parsed);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params }) => {
  await mailboxService.deleteRule(params.id);
  return ok({ deleted: true });
});
