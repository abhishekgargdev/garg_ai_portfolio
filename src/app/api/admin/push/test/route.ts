import { ok, withAdmin } from '@/lib/api';
import { pushTestSchema } from '@/lib/validators/push';
import { pushService } from '@/services/push.service';

export const POST = withAdmin(async (req) => {
  const rawBody = await req.text();
  const parsed = pushTestSchema.parse(rawBody ? JSON.parse(rawBody) : {});
  const result = await pushService.sendTestPush(parsed.subscriptionId);
  const res = ok(result);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
