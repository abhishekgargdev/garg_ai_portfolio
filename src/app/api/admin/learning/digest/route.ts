import { ok, withAdmin } from '@/lib/api';
import { sendDigestInputSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const POST = withAdmin(async (req) => {
  const raw = await req.text();
  const body = raw.trim() ? JSON.parse(raw) : {};
  const parsed = sendDigestInputSchema.parse(body);
  const result = await learningService.sendWeeklyDigest(parsed);
  return ok(result, { sent: result.sent });
});
