import { NextRequest } from 'next/server';
import { handleApiError, ok } from '@/lib/api';
import { calendarSummaryQuerySchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const parsed = calendarSummaryQuerySchema.parse({
      from: sp.get('from') ?? undefined,
      to: sp.get('to') ?? undefined,
      year: sp.get('year') ?? undefined,
      types: sp.get('types') ?? undefined,
    });

    const summary = await calendarService.getSummary({
      ...parsed,
      visibility: 'public',
    });

    const res = ok(summary, { activeDays: summary.activeDays });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
