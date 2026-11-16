import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/api';
import { calendarQuerySchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const parsed = calendarQuerySchema.parse({
    from: sp.get('from') ?? undefined,
    to: sp.get('to') ?? undefined,
    types: sp.get('types') ?? undefined,
    statuses: sp.get('statuses') ?? undefined,
    sources: sp.get('sources') ?? undefined,
    tags: sp.get('tags') ?? undefined,
    q: sp.get('q') ?? undefined,
    visibilityFilter: sp.get('visibilityFilter') ?? undefined,
    onlyAttention: sp.get('onlyAttention') ?? undefined,
  });

  const exported = await calendarService.exportFilteredCsv({
    ...parsed,
    visibility: 'admin',
  });

  return new NextResponse(exported.csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${exported.filename}"`,
      'Cache-Control': 'no-store',
    },
  });
});
