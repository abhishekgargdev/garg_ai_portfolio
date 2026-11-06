import { ok, withAdmin } from '@/lib/api';
import { linkedinService } from '@/services/linkedin.service';

export const POST = withAdmin<{ id: string }>(async (_req, { params }) => {
  const duplicated = await linkedinService.duplicatePost(params.id);
  return ok(duplicated, {}, 201);
});
