import { ok, withAdmin } from '@/lib/api';
import { notificationMarkReadSchema } from '@/lib/validators/dashboard';
import { dashboardService } from '@/services/dashboard.service';

export const GET = withAdmin(async () => {
  const payload = await dashboardService.listNotifications();
  const res = ok(payload);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});

export const PATCH = withAdmin(async (req) => {
  const raw = await req.json();
  const parsed = notificationMarkReadSchema.parse(raw);
  const result = await dashboardService.markNotificationsRead(parsed);
  const res = ok(result);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
