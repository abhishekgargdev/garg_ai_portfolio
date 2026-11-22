import { ok, withAdmin } from '@/lib/api';
import { analyticsQuerySchema } from '@/lib/validators/dashboard';
import { dashboardService } from '@/services/dashboard.service';

export const GET = withAdmin(async (req) => {
  const parsed = analyticsQuerySchema.parse({
    range: req.nextUrl.searchParams.get('range') ?? undefined,
  });

  const analytics = await dashboardService.getAnalytics(parsed.range);
  const res = ok(analytics);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
