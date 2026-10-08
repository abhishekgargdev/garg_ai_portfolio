import { ok, withAdmin } from '@/lib/api';
import { dashboardService } from '@/services/dashboard.service';

export const GET = withAdmin(async () => {
  const summary = await dashboardService.getSummary();
  const res = ok(summary);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
