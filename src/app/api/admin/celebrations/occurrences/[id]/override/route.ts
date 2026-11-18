import { ok, withAdmin } from '@/lib/api';
import { celebrationOverrideSchema } from '@/lib/validators/celebrations';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const { id } = await params;
  const body = await req.json();
  const parsed = celebrationOverrideSchema.parse(body);
  const result = await celebrationVerifyService.overrideOccurrence(id, parsed);
  return ok(result);
});
