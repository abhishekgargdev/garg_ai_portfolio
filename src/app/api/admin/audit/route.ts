import { ok, withAdmin } from '@/lib/api';
import { auditQuerySchema } from '@/lib/validators/system';
import { auditService } from '@/services/audit.service';

export const GET = withAdmin(async (req) => {
  const parsed = auditQuerySchema.parse({
    action: req.nextUrl.searchParams.get('action') ?? undefined,
    outcome: req.nextUrl.searchParams.get('outcome') ?? undefined,
    entity: req.nextUrl.searchParams.get('entity') ?? undefined,
    search: req.nextUrl.searchParams.get('search') ?? undefined,
    from: req.nextUrl.searchParams.get('from') ?? undefined,
    to: req.nextUrl.searchParams.get('to') ?? undefined,
    page: req.nextUrl.searchParams.get('page') ?? undefined,
    limit: req.nextUrl.searchParams.get('limit') ?? undefined,
  });

  const data = await auditService.listLogs(parsed);
  return ok(data, {
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
  });
});
