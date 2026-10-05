import { ok, withAdmin } from '@/lib/api';
import { pushService } from '@/services/push.service';

export const GET = withAdmin(async () => {
  const config = pushService.getPublicConfig();
  const subscriptions = await pushService.listSubscriptions();
  const res = ok({
    configured: config.configured,
    vapidPublicKey: config.vapidPublicKey,
    subscriptions,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
