import { ok, withAdmin } from '@/lib/api';
import { linkedinService } from '@/services/linkedin.service';

export const POST = withAdmin(async (_req, { actor }) => {
  const status = await linkedinService.disconnect(actor);
  return ok(status);
});
