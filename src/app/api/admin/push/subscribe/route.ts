import { ok, withAdmin } from '@/lib/api';
import { pushSubscribeSchema } from '@/lib/validators/push';
import { pushService } from '@/services/push.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = pushSubscribeSchema.parse(body);
  const userAgent = req.headers.get('user-agent') || '';
  const subscription = await pushService.subscribe(parsed, userAgent);
  const res = ok(subscription, undefined, 201);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
