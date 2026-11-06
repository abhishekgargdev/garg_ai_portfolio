import { ok, withAdmin } from '@/lib/api';
import { linkedinService } from '@/services/linkedin.service';

export const POST = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const post = await linkedinService.publishPostNow(params.id, actor);
  return ok(post);
});
