import { ok, withAdmin } from '@/lib/api';
import { articleUpdateSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const PATCH = withAdmin<{ id: string }>(async (req, { params }) => {
  const body = await req.json();
  const parsed = articleUpdateSchema.parse(body);
  const updated = await linkedinService.updateArticle(params.id, parsed);
  return ok(updated);
});
