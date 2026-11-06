import { ok, withAdmin } from '@/lib/api';
import { linkedinService } from '@/services/linkedin.service';

export const GET = withAdmin(async (req, { actor }) => {
  const origin = req.nextUrl.searchParams.get('origin') || req.nextUrl.origin;
  const data = await linkedinService.getConnectUrl(actor.email, origin);
  return ok(data);
});
