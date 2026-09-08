import { ok, withHandler } from '@/lib/api';
import { getAdminSession } from '@/lib/auth/session';

export const GET = withHandler(async () => {
  const session = await getAdminSession();
  return ok({
    authenticated: Boolean(session),
    email: session?.email ?? null,
    role: session?.role ?? null,
    rememberMe: Boolean(session?.rememberMe),
    expiresAt: session?.exp ? new Date(session.exp * 1000).toISOString() : null,
  });
});
