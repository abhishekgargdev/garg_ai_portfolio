import { ok, withAdmin } from '@/lib/api';
import { calendarSummaryQuerySchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const parsed = calendarSummaryQuerySchema.parse({
    from: sp.get('from') ?? undefined,
    to: sp.get('to') ?? undefined,
    year: sp.get('year') ?? undefined,
    types: sp.get('types') ?? undefined,
  });

  const summary = await calendarService.getSummary({
    ...parsed,
    visibility: 'admin',
  });

  return ok(summary, { activeDays: summary.activeDays });
});
