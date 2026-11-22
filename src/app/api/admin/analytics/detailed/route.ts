import { ok, withAdmin } from '@/lib/api';
import { analyticsDateQuerySchema } from '@/lib/validators/system';
import { analyticsService } from '@/services/analytics.service';

export const GET = withAdmin(async (req) => {
  const parsed = analyticsDateQuerySchema.parse({
    from: req.nextUrl.searchParams.get('from') ?? undefined,
    to: req.nextUrl.searchParams.get('to') ?? undefined,
    days: req.nextUrl.searchParams.get('days') ?? undefined,
    eventType: req.nextUrl.searchParams.get('eventType') ?? undefined,
  });

  const data = await analyticsService.getDetailed(parsed);
  return ok(data);
});
