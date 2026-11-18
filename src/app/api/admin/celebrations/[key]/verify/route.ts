import { ok, withAdmin } from '@/lib/api';
import { celebrationVerifyRequestSchema } from '@/lib/validators/celebrations';
import { celebrationVerifyService } from '@/services/celebrationVerify.service';

export const POST = withAdmin<{ key: string }>(async (req, { params }) => {
  const { key } = await params;
  const raw = await req.json().catch(() => ({}));
  const parsed = celebrationVerifyRequestSchema.parse(raw);
  const outcome = await celebrationVerifyService.verifyCelebrationForYear(key, parsed.year);
  return ok(outcome);
});
