import { ok, withAdmin } from '@/lib/api';
import { pushUpdateSubscriptionSchema } from '@/lib/validators/push';
import { pushService } from '@/services/push.service';

export const PATCH = withAdmin<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const body = await req.json();
  const parsed = pushUpdateSubscriptionSchema.parse(body);
  const updated = await pushService.updateSubscription(id, parsed);
  const res = ok(updated);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params }) => {
  const { id } = await params;
  await pushService.deleteSubscription(id);
  const res = ok({ deleted: true, id });
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
