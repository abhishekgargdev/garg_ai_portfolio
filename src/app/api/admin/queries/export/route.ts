import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/api';
import { queriesListQuerySchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const parsed = queriesListQuerySchema.parse({
    bucket: sp.get('bucket') || undefined,
    status: sp.get('status') || undefined,
    starred: sp.get('starred') || undefined,
    subject: sp.get('subject') || undefined,
    search: sp.get('search') || undefined,
    dateFrom: sp.get('dateFrom') || undefined,
    dateTo: sp.get('dateTo') || undefined,
  });

  const { csv, filename } = await queryService.exportCsv({
    bucket: parsed.bucket,
    status: parsed.status,
    starred: parsed.starred,
    subject: parsed.subject,
    search: parsed.search,
    dateFrom: parsed.dateFrom,
    dateTo: parsed.dateTo,
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
});
