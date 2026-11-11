import { ok, withAdmin } from '@/lib/api';
import { targetService } from '@/services/target.service';

export const POST = withAdmin<{ id: string }>(async (_req, { params }) => {
  const result = await targetService.generateCompanyPostIdea(params.id);
  return ok(result, {}, 201);
});
