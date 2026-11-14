import { ok, withAdmin } from '@/lib/api';
import { mailboxAccountPatchSchema } from '@/lib/validators/mailboxes';
import { mailboxService } from '@/services/mailbox.service';

export const PATCH = withAdmin<{ id: string }>(async (req, { params }) => {
  const body = await req.json();
  const parsed = mailboxAccountPatchSchema.parse(body);
  const updated = await mailboxService.patchAccount(params.id, parsed);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params }) => {
  await mailboxService.disconnectAccount(params.id);
  return ok({ deleted: true });
});
