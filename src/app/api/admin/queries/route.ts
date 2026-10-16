import { ok, withAdmin } from '@/lib/api';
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
    page: sp.get('page') || undefined,
    limit: sp.get('limit') || undefined,
  });

  const data = await queryService.listQueries(parsed);
  return ok(data, { pagination: data.pagination });
});
