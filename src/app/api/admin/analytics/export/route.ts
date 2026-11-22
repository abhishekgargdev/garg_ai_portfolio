import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/api';
import { analyticsDateQuerySchema } from '@/lib/validators/system';
import { analyticsService } from '@/services/analytics.service';

export const GET = withAdmin(async (req) => {
  const parsed = analyticsDateQuerySchema.parse({
    from: req.nextUrl.searchParams.get('from') ?? undefined,
    to: req.nextUrl.searchParams.get('to') ?? undefined,
    days: req.nextUrl.searchParams.get('days') ?? undefined,
    eventType: req.nextUrl.searchParams.get('eventType') ?? undefined,
  });

  const { csv, filename } = await analyticsService.exportCsv(parsed);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
});
