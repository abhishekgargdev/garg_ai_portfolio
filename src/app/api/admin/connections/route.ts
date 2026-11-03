import { ok, withAdmin } from '@/lib/api';
import { tokenService } from '@/services/token.service';

export const GET = withAdmin(async (req) => {
  const origin = req.nextUrl.searchParams.get('origin') || req.nextUrl.origin;
  const overview = await tokenService.getOverview(origin);
  const res = ok(overview);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
