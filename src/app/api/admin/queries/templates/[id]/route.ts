import { ok, withAdmin } from '@/lib/api';
import { replyTemplateUpdateSchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const PATCH = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const raw = await req.json();
  const parsed = replyTemplateUpdateSchema.parse(raw);
  const updated = await queryService.updateTemplate(params.id, parsed, actor);
  return ok(updated);
});

export const DELETE = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const deleted = await queryService.deleteTemplate(params.id, actor);
  return ok(deleted);
});
