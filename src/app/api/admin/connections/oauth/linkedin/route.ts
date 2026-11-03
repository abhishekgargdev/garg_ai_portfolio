import { ok, withAdmin } from '@/lib/api';
import { linkedinOAuthStartQuerySchema } from '@/lib/validators/connections';
import { tokenService } from '@/services/token.service';

export const GET = withAdmin(async (req, ctx) => {
  const parsed = linkedinOAuthStartQuerySchema.parse({
    origin: req.nextUrl.searchParams.get('origin') ?? undefined,
    reconnectAccountId: req.nextUrl.searchParams.get('reconnectAccountId') ?? undefined,
  });

  const payload = await tokenService.startLinkedinOAuth({
    actorEmail: ctx.session.email,
    origin: parsed.origin || req.nextUrl.origin,
    reconnectAccountId: parsed.reconnectAccountId,
  });

  const res = ok(payload);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
