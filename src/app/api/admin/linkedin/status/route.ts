import { ok, withAdmin } from '@/lib/api';
import { linkedinSettingsPatchSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const GET = withAdmin(async (req) => {
  const origin = req.nextUrl.searchParams.get('origin') || req.nextUrl.origin;
  const status = await linkedinService.getConnectionStatus(origin);
  return ok(status);
});

export const PATCH = withAdmin(async (req, { actor }) => {
  const body = await req.json();
  const parsed = linkedinSettingsPatchSchema.parse(body);
  const status = await linkedinService.updateSettings(parsed.approvalRequired, actor);
  return ok(status);
});
