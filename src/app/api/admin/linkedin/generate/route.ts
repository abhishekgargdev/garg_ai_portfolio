import { ok, withAdmin } from '@/lib/api';
import { generateLinkedinPostSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = generateLinkedinPostSchema.parse(body);
  const data = await linkedinService.generatePostVariants(parsed);
  return ok(data);
});
