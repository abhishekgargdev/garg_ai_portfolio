import { ok, withAdmin } from '@/lib/api';
import { queryPatchSchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const GET = withAdmin<{ id: string }>(async (req, { params }) => {
  const markRead = req.nextUrl.searchParams.get('markRead') !== 'false';
  const query = await queryService.getQueryById(params.id, markRead);
  return ok(query);
});

export const PATCH = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const raw = await req.json();
  const parsed = queryPatchSchema.parse(raw);
  const updated = await queryService.updateQuery(params.id, parsed, actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const result = await queryService.deleteQuery(params.id, actor);
  return ok(result);
});
