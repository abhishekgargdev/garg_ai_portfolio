import { ok, withAdmin } from '@/lib/api';
import { targetOutreachSchema } from '@/lib/validators/linkedin';
import { targetService } from '@/services/target.service';

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const body = await req.json().catch(() => ({}));
  const parsed = targetOutreachSchema.parse(body);
  const result = await targetService.generateOutreachMessage(params.id, parsed);
  return ok(result);
});
