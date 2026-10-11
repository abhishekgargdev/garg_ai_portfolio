import { buildPaginationMeta, ok, parsePagination, withAdmin } from '@/lib/api';
import { bulkActionSchema, paginationQuerySchema } from '@/lib/validators/common';
import { sectionService } from '@/services/section.service';

export const GET = withAdmin<{ section: string }>(async (req, { params }) => {
  const pagination = parsePagination(req);
  const query = paginationQuerySchema.parse({
    page: pagination.page,
    limit: pagination.limit,
    search: req.nextUrl.searchParams.get('search') ?? '',
    status: req.nextUrl.searchParams.get('status') ?? 'all',
  });

  const { items, total } = await sectionService.listAdmin(params.section, {
    search: query.search,
    status: query.status,
    pagination,
  });

  return ok(items, { pagination: buildPaginationMeta(total, pagination) });
});

export const POST = withAdmin<{ section: string }>(async (req, { params, session }) => {
  const body = (await req.json()) as Record<string, unknown>;
  const created = await sectionService.create(params.section, body, session.email);
  return ok(created, null, 201);
});

export const PATCH = withAdmin<{ section: string }>(async (req, { params, session }) => {
  const raw = await req.json();
  const parsed = bulkActionSchema.parse(raw);
  const result = await sectionService.bulkAction(
    params.section,
    parsed.ids,
    parsed.action,
    session.email,
  );
  return ok(result);
});
