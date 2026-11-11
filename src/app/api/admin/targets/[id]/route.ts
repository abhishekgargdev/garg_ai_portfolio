import { ok, withAdmin } from '@/lib/api';
import { targetUpdateSchema } from '@/lib/validators/linkedin';
import { targetService } from '@/services/target.service';

export const GET = withAdmin<{ id: string }>(async (_req, { params }) => {
  const detail = await targetService.getTargetDetail(params.id);
  return ok(detail);
});

export const PATCH = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const body = await req.json();
  const parsed = targetUpdateSchema.parse(body);
  const updated = await targetService.updateTarget(params.id, parsed, actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  await targetService.deleteTarget(params.id, actor);
  return ok({ deleted: true });
});
