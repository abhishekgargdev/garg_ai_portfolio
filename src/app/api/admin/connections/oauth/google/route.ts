import { ok, withAdmin } from '@/lib/api';
import { googleOAuthStartQuerySchema } from '@/lib/validators/connections';
import { tokenService } from '@/services/token.service';

export const GET = withAdmin(async (req, ctx) => {
  const parsed = googleOAuthStartQuerySchema.parse({
    origin: req.nextUrl.searchParams.get('origin') ?? undefined,
    loginHint: req.nextUrl.searchParams.get('loginHint') ?? undefined,
    reconnectAccountId: req.nextUrl.searchParams.get('reconnectAccountId') ?? undefined,
    permanentDeleteOptIn: req.nextUrl.searchParams.get('permanentDeleteOptIn') ?? undefined,
  });

  const payload = await tokenService.startGoogleOAuth({
    actorEmail: ctx.session.email,
    origin: parsed.origin || req.nextUrl.origin,
    loginHint: parsed.loginHint,
    reconnectAccountId: parsed.reconnectAccountId,
    permanentDeleteOptIn: parsed.permanentDeleteOptIn,
  });

  const res = ok(payload);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
